// SPDX-License-Identifier: GPL-3.0-or-later

#include "server/bridge/web_session_bridge.h"

#include "server/server.h"
#include "server/room/lobby.h"
#include "server/user/serverplayer.h"
#include "core/c-wrapper.h"

#include <QCryptographicHash>
#include <QDateTime>
#include <QDir>
#include <QFileInfo>
#include <QLocalServer>
#include <QLocalSocket>
#include <QUuid>

#include <cmath>
#include <limits>

namespace {

constexpr int kErrInvalidRequest = -32600;
constexpr int kErrMethodNotFound = -32601;
constexpr int kErrInvalidParams = -32602;
constexpr int kErrInternalError = -32000;

}

WebSessionBridge::WebSessionBridge(Server *server, QObject *parent)
  : QObject(parent), m_server(server) {
  m_socket_path = resolveSocketPath();
  if (m_socket_path.isEmpty()) {
    qInfo("WebSessionBridge disabled: no socket path provided");
    return;
  }

  QFileInfo info(m_socket_path);
  QDir().mkpath(info.path());

  QLocalServer::removeServer(m_socket_path);

  m_local_server = new QLocalServer(this);
  if (!m_local_server->listen(m_socket_path)) {
    qWarning("WebSessionBridge failed to listen on %s: %s",
      qUtf8Printable(m_socket_path), qUtf8Printable(m_local_server->errorString()));
    return;
  }

  connect(m_local_server, &QLocalServer::newConnection, this, &WebSessionBridge::onNewConnection);
  m_enabled = true;
  qInfo("WebSessionBridge listening on %s", qUtf8Printable(m_socket_path));
}

WebSessionBridge::~WebSessionBridge() {
  if (m_enabled) {
    QLocalServer::removeServer(m_socket_path);
  }
}

bool WebSessionBridge::enabled() const {
  return m_enabled;
}

QString WebSessionBridge::resolveSocketPath() const {
  auto fromEnv = qEnvironmentVariable("WEB_BRIDGE_SOCKET");
  if (!fromEnv.isEmpty()) {
    return fromEnv;
  }

  auto fromConfig = m_server->getConfig("webBridgeSocket").toString();
  if (!fromConfig.isEmpty()) {
    return fromConfig;
  }

  return QString();
}

void WebSessionBridge::onNewConnection() {
  while (m_local_server->hasPendingConnections()) {
    auto socket = m_local_server->nextPendingConnection();
    if (!socket) continue;

    {
      QMutexLocker locker(&m_mutex);
      m_connections.insert(socket, ConnectionState{});
    }

    connect(socket, &QLocalSocket::readyRead, this, &WebSessionBridge::onSocketReadyRead);
    connect(socket, &QLocalSocket::disconnected, this, &WebSessionBridge::onSocketDisconnected);
  }
}

void WebSessionBridge::onSocketReadyRead() {
  auto socket = qobject_cast<QLocalSocket *>(sender());
  if (!socket) return;

  QByteArray incoming = socket->readAll();
  QByteArray pending;

  {
    QMutexLocker locker(&m_mutex);
    if (!m_connections.contains(socket)) return;
    m_connections[socket].buffer += incoming;
    pending = m_connections[socket].buffer;
    m_connections[socket].buffer.clear();
  }

  while (true) {
    int idx = pending.indexOf('\n');
    if (idx < 0) break;

    auto line = pending.first(idx).trimmed();
    pending.remove(0, idx + 1);
    if (!line.isEmpty()) {
      handleJsonRpcLine(socket, line);
    }
  }

  if (!pending.isEmpty()) {
    QMutexLocker locker(&m_mutex);
    if (m_connections.contains(socket)) {
      m_connections[socket].buffer += pending;
    }
  }
}

void WebSessionBridge::onSocketDisconnected() {
  auto socket = qobject_cast<QLocalSocket *>(sender());
  if (!socket) return;

  QString subscribedSessionId;
  {
    QMutexLocker locker(&m_mutex);
    auto it = m_connections.find(socket);
    if (it != m_connections.end()) {
      subscribedSessionId = it->subscribedSessionId;
      m_connections.erase(it);
    }

    if (!subscribedSessionId.isEmpty() && m_sessions.contains(subscribedSessionId)) {
      m_sessions[subscribedSessionId].subscribers.remove(socket);
    }
  }

  socket->deleteLater();
}

void WebSessionBridge::handleJsonRpcLine(QLocalSocket *socket, const QByteArray &line) {
  QJsonParseError parseError;
  auto doc = QJsonDocument::fromJson(line, &parseError);
  if (parseError.error != QJsonParseError::NoError || !doc.isObject()) {
    sendJsonObject(socket, makeRpcError(QJsonValue(), kErrInvalidRequest, "invalid jsonrpc payload"));
    return;
  }

  auto response = dispatchJsonRpcRequest(socket, doc.object());
  if (!response.isEmpty()) {
    sendJsonObject(socket, response);
  }
}

QJsonObject WebSessionBridge::dispatchJsonRpcRequest(QLocalSocket *socket, const QJsonObject &request) {
  auto jsonrpc = request.value("jsonrpc").toString();
  auto method = request.value("method").toString();
  auto id = request.value("id");

  if (jsonrpc != "2.0" || method.isEmpty()) {
    return makeRpcError(id, kErrInvalidRequest, "invalid jsonrpc request");
  }

  auto params = request.value("params");
  if (!params.isObject()) {
    return makeRpcError(id, kErrInvalidParams, "params must be object");
  }
  auto paramsObj = params.toObject();

  if (method == "session.create") {
    auto username = paramsObj.value("username").toString();
    auto password = paramsObj.value("password").toString();
    if (username.isEmpty() || password.isEmpty()) {
      return makeRpcError(id, kErrInvalidParams, "username/password is required");
    }

    if (m_server->getPlayers().count() >= m_server->getConfig("capacity").toInt()) {
      return makeRpcError(id, kErrInternalError, "server is full");
    }

    auto auth = authenticateUser(username, password);
    if (!auth.ok) {
      return makeRpcError(id, kErrInternalError, auth.error);
    }

    if (auto old = m_server->findPlayer(auth.userId)) {
      old->doNotify("ErrorDlg", "others logged in again with this name");
      emit old->kicked();
    }

    auto sessionId = QUuid::createUuid().toString(QUuid::WithoutBraces);

    auto player = new ServerPlayer(m_server->lobby());
    player->setParent(m_server);
    player->setScreenName(auth.username);
    player->setAvatar(auth.avatar.isEmpty() ? QStringLiteral("liubei") : auth.avatar);
    player->setId(auth.userId);
    player->setUuid(QStringLiteral("web-%1").arg(sessionId));
    player->enableBridgeTransport(sessionId);

    connect(player, &ServerPlayer::bridgePacket, this, &WebSessionBridge::onPlayerBridgePacket);

    m_server->addPlayer(player);
    m_server->setupPlayer(player, true);

    auto result = m_server->database().select(
      QString("SELECT totalGameTime FROM usergameinfo WHERE id=%1;").arg(auth.userId)
    );
    int totalTime = 0;
    if (!result.isEmpty()) {
      totalTime = result[0]["totalGameTime"].toInt();
    }
    player->addTotalGameTime(totalTime);
    player->doNotify("AddTotalGameTime", QCborArray{ auth.userId, totalTime }.toCborValue().toCbor());

    m_server->lobby()->addPlayer(player);

    {
      QMutexLocker locker(&m_mutex);
      auto &session = m_sessions[sessionId];
      session.sessionId = sessionId;
      session.userId = auth.userId;
      session.username = auth.username;
      session.nickname = auth.username;
      session.player = player;
      m_player_to_session.insert(player, sessionId);
    }

    QJsonObject ret;
    ret.insert("sessionId", sessionId);
    ret.insert("userId", QString::number(auth.userId));
    ret.insert("nickname", auth.username);
    return makeRpcResult(id, ret);
  }

  if (method == "session.close") {
    auto sessionId = paramsObj.value("sessionId").toString();
    if (sessionId.isEmpty()) {
      return makeRpcError(id, kErrInvalidParams, "sessionId is required");
    }

    closeSessionInternal(sessionId);
    return makeRpcResult(id, QJsonObject{ {"ok", true} });
  }

  if (method == "session.command") {
    auto sessionId = paramsObj.value("sessionId").toString();
    auto command = paramsObj.value("command").toString();

    if (sessionId.isEmpty() || command.isEmpty()) {
      return makeRpcError(id, kErrInvalidParams, "sessionId/command is required");
    }

    ServerPlayer *player = nullptr;
    {
      QMutexLocker locker(&m_mutex);
      if (!m_sessions.contains(sessionId)) {
        return makeRpcError(id, kErrInternalError, "session not found");
      }
      player = m_sessions[sessionId].player;
    }

    if (!player) {
      return makeRpcError(id, kErrInternalError, "session player missing");
    }

    if (command == "Heartbeat") {
      player->alive = true;
      return makeRpcResult(id, QJsonObject{ {"ok", true} });
    }

    auto payload = jsonToCbor(paramsObj.value("data")).toCbor();
    player->onNotificationGot(command.toUtf8(), payload);
    return makeRpcResult(id, QJsonObject{ {"ok", true} });
  }

  if (method == "session.reply") {
    auto sessionId = paramsObj.value("sessionId").toString();
    if (sessionId.isEmpty()) {
      return makeRpcError(id, kErrInvalidParams, "sessionId is required");
    }

    ServerPlayer *player = nullptr;
    {
      QMutexLocker locker(&m_mutex);
      if (!m_sessions.contains(sessionId)) {
        return makeRpcError(id, kErrInternalError, "session not found");
      }
      player = m_sessions[sessionId].player;
    }

    if (!player) {
      return makeRpcError(id, kErrInternalError, "session player missing");
    }

    auto payload = jsonToCbor(paramsObj.value("data")).toCbor();
    player->pushBridgeReply(payload);
    return makeRpcResult(id, QJsonObject{ {"ok", true} });
  }

  if (method == "session.subscribe") {
    auto sessionId = paramsObj.value("sessionId").toString();
    if (sessionId.isEmpty()) {
      return makeRpcError(id, kErrInvalidParams, "sessionId is required");
    }

    {
      QMutexLocker locker(&m_mutex);
      if (!m_sessions.contains(sessionId) || !m_connections.contains(socket)) {
        return makeRpcError(id, kErrInternalError, "session or connection not found");
      }

      auto &conn = m_connections[socket];
      if (!conn.subscribedSessionId.isEmpty() && m_sessions.contains(conn.subscribedSessionId)) {
        m_sessions[conn.subscribedSessionId].subscribers.remove(socket);
      }

      conn.subscribedSessionId = sessionId;
      m_sessions[sessionId].subscribers.insert(socket);
    }

    return makeRpcResult(id, QJsonObject{ {"ok", true} });
  }

  return makeRpcError(id, kErrMethodNotFound, QString("method not found: %1").arg(method));
}

QJsonObject WebSessionBridge::makeRpcResult(const QJsonValue &id, const QJsonValue &result) const {
  return QJsonObject {
    { "jsonrpc", "2.0" },
    { "id", id },
    { "result", result },
  };
}

QJsonObject WebSessionBridge::makeRpcError(const QJsonValue &id, int code, const QString &message) const {
  return QJsonObject {
    { "jsonrpc", "2.0" },
    { "id", id },
    { "error", QJsonObject {
      { "code", code },
      { "message", message },
    } },
  };
}

void WebSessionBridge::sendJsonObject(QLocalSocket *socket, const QJsonObject &obj) {
  if (!socket) return;
  auto bytes = QJsonDocument(obj).toJson(QJsonDocument::Compact);
  bytes.append('\n');
  socket->write(bytes);
  socket->flush();
}

void WebSessionBridge::onPlayerBridgePacket(const QByteArray &command, const QByteArray &cborData, bool isRequest) {
  auto player = qobject_cast<ServerPlayer *>(sender());
  if (!player) return;

  QString sessionId;
  SessionInfo sessionCopy;

  {
    QMutexLocker locker(&m_mutex);
    auto it = m_player_to_session.find(player);
    if (it == m_player_to_session.end()) return;
    sessionId = it.value();
    if (!m_sessions.contains(sessionId)) return;
    sessionCopy = m_sessions[sessionId];
  }

  sendSessionNotification(sessionCopy, command, cborData, isRequest);
}

void WebSessionBridge::sendSessionNotification(const SessionInfo &session, const QByteArray &command, const QByteArray &cborData, bool isRequest) {
  QJsonObject params {
    { "sessionId", session.sessionId },
    { "command", QString::fromUtf8(command) },
    { "data", cborPayloadToJson(cborData) },
    { "isRequest", isRequest },
  };

  QJsonObject packet {
    { "jsonrpc", "2.0" },
    { "method", "session.event" },
    { "params", params },
  };

  for (auto socket : session.subscribers) {
    sendJsonObject(socket, packet);
  }
}

WebSessionBridge::AuthResult WebSessionBridge::authenticateUser(const QString &username, const QString &password) {
  AuthResult ret;
  ret.username = username;

  if (username.isEmpty() || !Sqlite3::checkString(username) || !m_server->checkBanWord(username)) {
    ret.error = "invalid user name";
    return ret;
  }

  if (!m_server->nameIsInWhiteList(username)) {
    ret.error = "user name not in whitelist";
    return ret;
  }

  auto &db = m_server->database();
  auto result = db.select(QString("SELECT * FROM userinfo WHERE name='%1';").arg(username));

  if (result.isEmpty()) {
    auto salt = QByteArray::number(QRandomGenerator::securelySeeded()(), 16);
    auto hash = QCryptographicHash::hash(password.toUtf8() + salt, QCryptographicHash::Sha256).toHex();
    db.exec(QString("INSERT INTO userinfo (name,password,salt,avatar,lastLoginIp,banned) VALUES ('%1','%2','%3','%4','%5',%6);")
      .arg(username)
      .arg(QString(hash))
      .arg(QString(salt))
      .arg("liubei")
      .arg("web-bridge")
      .arg("FALSE"));

    result = db.select(QString("SELECT * FROM userinfo WHERE name='%1';").arg(username));
    if (result.isEmpty()) {
      ret.error = "failed to create user";
      return ret;
    }

    auto id = result[0]["id"].toInt();
    db.exec(QString("INSERT OR IGNORE INTO usergameinfo (id, registerTime, lastLoginTime, totalGameTime) VALUES (%1, %2, %2, 0);")
      .arg(id)
      .arg(QDateTime::currentSecsSinceEpoch()));
  }

  auto obj = result[0];
  if (obj["banned"].toInt() != 0) {
    ret.error = "you have been banned";
    return ret;
  }

  auto salt = obj["salt"].toLatin1();
  auto hash = QCryptographicHash::hash(password.toUtf8() + salt, QCryptographicHash::Sha256).toHex();
  if (hash != obj["password"].toLatin1()) {
    ret.error = "username or password error";
    return ret;
  }

  ret.ok = true;
  ret.userId = obj["id"].toInt();
  ret.avatar = obj["avatar"];
  updateUserLoginData(ret.userId);
  return ret;
}

void WebSessionBridge::updateUserLoginData(int id) {
  m_server->beginTransaction();
  auto &db = m_server->database();
  db.exec(QString("UPDATE userinfo SET lastLoginIp='web-bridge' WHERE id=%1;").arg(id));
  db.exec(QString("INSERT OR IGNORE INTO usergameinfo (id, registerTime, totalGameTime) VALUES (%1, %2, 0);")
    .arg(id)
    .arg(QDateTime::currentSecsSinceEpoch()));
  db.exec(QString("UPDATE usergameinfo SET lastLoginTime=%2 WHERE id=%1;")
    .arg(id)
    .arg(QDateTime::currentSecsSinceEpoch()));
  m_server->endTransaction();
}

QJsonValue WebSessionBridge::cborPayloadToJson(const QByteArray &payload) const {
  if (payload == QByteArrayLiteral("__notready") || payload == QByteArrayLiteral("__cancel")) {
    return QString::fromUtf8(payload);
  }

  QCborParserError err;
  auto value = QCborValue::fromCbor(payload, &err);
  if (err.error != QCborError::NoError) {
    return QJsonObject {{ "$bin", QString::fromLatin1(payload.toBase64()) }};
  }

  return cborToJson(value);
}

QJsonValue WebSessionBridge::cborToJson(const QCborValue &value) const {
  switch (value.type()) {
    case QCborValue::Integer:
      return static_cast<double>(value.toInteger());
    case QCborValue::Double:
      return value.toDouble();
    case QCborValue::False:
    case QCborValue::True:
      return value.toBool();
    case QCborValue::Null:
    case QCborValue::Undefined:
      return QJsonValue();
    case QCborValue::String:
      return value.toString();
    case QCborValue::ByteArray: {
      auto bytes = value.toByteArray();
      QCborParserError err;
      auto nested = QCborValue::fromCbor(bytes, &err);
      if (err.error == QCborError::NoError && nested.isValid() && nested.type() != QCborValue::ByteArray) {
        return cborToJson(nested);
      }
      return QJsonObject {{ "$bin", QString::fromLatin1(bytes.toBase64()) }};
    }
    case QCborValue::Array: {
      QJsonArray arr;
      for (auto item : value.toArray()) {
        arr.append(cborToJson(item));
      }
      return arr;
    }
    case QCborValue::Map: {
      QJsonObject obj;
      auto map = value.toMap();
      for (auto it = map.begin(); it != map.end(); ++it) {
        QString key;
        if (it.key().isString()) {
          key = it.key().toString();
        } else if (it.key().isInteger()) {
          key = QString::number(it.key().toInteger());
        } else {
          key = QString::fromUtf8(it.key().toDiagnosticNotation());
        }
        obj.insert(key, cborToJson(it.value()));
      }
      return obj;
    }
    default:
      return QJsonValue::fromVariant(value.toVariant());
  }
}

QCborValue WebSessionBridge::jsonToCbor(const QJsonValue &value) const {
  switch (value.type()) {
    case QJsonValue::Null:
    case QJsonValue::Undefined:
      return QCborValue();
    case QJsonValue::Bool:
      return QCborValue(value.toBool());
    case QJsonValue::Double: {
      auto d = value.toDouble();
      if (std::isfinite(d) && std::floor(d) == d &&
          d >= static_cast<double>(std::numeric_limits<qint64>::min()) &&
          d <= static_cast<double>(std::numeric_limits<qint64>::max())) {
        return QCborValue(static_cast<qint64>(d));
      }
      return QCborValue(d);
    }
    case QJsonValue::String:
      return QCborValue(value.toString());
    case QJsonValue::Array: {
      QCborArray arr;
      for (auto item : value.toArray()) {
        arr.append(jsonToCbor(item));
      }
      return arr;
    }
    case QJsonValue::Object: {
      auto obj = value.toObject();
      if (obj.size() == 1 && obj.contains("$bin") && obj.value("$bin").isString()) {
        return QCborValue(QByteArray::fromBase64(obj.value("$bin").toString().toLatin1()));
      }

      QCborMap map;
      for (auto it = obj.begin(); it != obj.end(); ++it) {
        map.insert(it.key(), jsonToCbor(it.value()));
      }
      return map;
    }
  }

  return QCborValue();
}

void WebSessionBridge::closeSessionInternal(const QString &sessionId) {
  SessionInfo session;
  bool found = false;

  {
    QMutexLocker locker(&m_mutex);
    auto it = m_sessions.find(sessionId);
    if (it == m_sessions.end()) {
      return;
    }

    session = *it;
    for (auto socket : it->subscribers) {
      if (m_connections.contains(socket)) {
        m_connections[socket].subscribedSessionId.clear();
      }
    }

    m_player_to_session.remove(it->player);
    m_sessions.erase(it);
    found = true;
  }

  if (!found || !session.player) return;

  disconnect(session.player, &ServerPlayer::bridgePacket, this, &WebSessionBridge::onPlayerBridgePacket);
  session.player->disableBridgeTransport();
  emit session.player->kicked();
}
