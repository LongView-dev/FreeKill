// SPDX-License-Identifier: GPL-3.0-or-later

#ifndef _WEB_SESSION_BRIDGE_H
#define _WEB_SESSION_BRIDGE_H

#include <QByteArray>
#include <QCborValue>
#include <QHash>
#include <QJsonObject>
#include <QJsonValue>
#include <QMutex>
#include <QObject>
#include <QSet>
#include <QString>

class Server;
class ServerPlayer;
class QLocalServer;
class QLocalSocket;

class WebSessionBridge : public QObject {
  Q_OBJECT
public:
  explicit WebSessionBridge(Server *server, QObject *parent = nullptr);
  ~WebSessionBridge() override;

  bool enabled() const;

private slots:
  void onNewConnection();
  void onSocketReadyRead();
  void onSocketDisconnected();
  void onPlayerBridgePacket(const QByteArray &command, const QByteArray &cborData, bool isRequest);

private:
  struct SessionInfo {
    QString sessionId;
    int userId = 0;
    QString username;
    QString nickname;
    ServerPlayer *player = nullptr;
    QSet<QLocalSocket *> subscribers;
  };

  struct ConnectionState {
    QByteArray buffer;
    QString subscribedSessionId;
  };

  struct AuthResult {
    bool ok = false;
    QString error;
    int userId = 0;
    QString username;
    QString avatar;
  };

  Server *m_server;
  QLocalServer *m_local_server = nullptr;
  QString m_socket_path;
  bool m_enabled = false;

  mutable QMutex m_mutex;
  QHash<QString, SessionInfo> m_sessions;
  QHash<ServerPlayer *, QString> m_player_to_session;
  QHash<QLocalSocket *, ConnectionState> m_connections;

  QString resolveSocketPath() const;

  void handleJsonRpcLine(QLocalSocket *socket, const QByteArray &line);
  QJsonObject dispatchJsonRpcRequest(QLocalSocket *socket, const QJsonObject &request);

  QJsonObject makeRpcResult(const QJsonValue &id, const QJsonValue &result) const;
  QJsonObject makeRpcError(const QJsonValue &id, int code, const QString &message) const;
  void sendJsonObject(QLocalSocket *socket, const QJsonObject &obj);
  void sendSessionNotification(const SessionInfo &session, const QByteArray &command, const QByteArray &cborData, bool isRequest);

  AuthResult authenticateUser(const QString &username, const QString &password);
  void updateUserLoginData(int id);

  QJsonValue cborPayloadToJson(const QByteArray &payload) const;
  QJsonValue cborToJson(const QCborValue &value) const;
  QCborValue jsonToCbor(const QJsonValue &value) const;

  void closeSessionInternal(const QString &sessionId);
};

#endif // _WEB_SESSION_BRIDGE_H
