<template>
  <section class="panel">
    <h3>当前请求</h3>
    <div v-if="!request" class="empty">暂无请求</div>
    <div v-else class="content">
      <div class="meta">{{ request.command }} · {{ request.isRequest ? 'request' : 'notify' }}</div>

      <div v-if="request.command === 'AskForChoice'" class="btns">
        <button v-for="choice in choiceOptions" :key="choice" @click="emitReply(choice)">{{ choice }}</button>
      </div>

      <div v-else-if="request.command === 'AskForChoices'" class="choice-box">
        <label v-for="choice in multiChoices.choices" :key="choice" class="check-item">
          <input v-model="selectedChoices" type="checkbox" :value="choice" />
          <span>{{ choice }}</span>
        </label>
        <button @click="emitReply(selectedChoices.slice(0, multiChoices.max))">提交选择</button>
      </div>

      <div v-else-if="request.command === 'AskForCardChosen'" class="btns">
        <button v-for="id in cardChoices" :key="id" @click="emitReply(id)">卡牌 {{ id }}</button>
      </div>

      <div v-else-if="request.command === 'PlayCard' || request.command === 'AskForUseCard' || request.command === 'AskForResponseCard'" class="btns">
        <button @click="emitReply('')">取消</button>
      </div>

      <div v-else-if="request.command === 'AskForUseActiveSkill'" class="btns">
        <button @click="emitReply({ card: { skill: 'choose_cards_skill', subcards: [] }, targets: [] })">提交空技能动作</button>
        <button @click="emitReply('')">取消</button>
      </div>

      <div class="json-box">
        <label>手工 JSON 回复</label>
        <textarea v-model="jsonReply" rows="6" />
        <button @click="submitJson">发送 JSON 回复</button>
      </div>

      <pre class="raw">{{ safeJson(request.data) }}</pre>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { RequestController } from "../services/requestController";
import type { ActiveRequest } from "../types/gateway";

const props = defineProps<{ request: ActiveRequest | null }>();
const emit = defineEmits<{
  reply: [payload: unknown];
}>();

const jsonReply = ref("{}");
const selectedChoices = ref<string[]>([]);

const choiceOptions = computed(() => RequestController.extractChoiceOptions(props.request?.data));
const multiChoices = computed(() => RequestController.extractMultiChoiceOptions(props.request?.data));
const cardChoices = computed(() => RequestController.extractChooseCardOptions(props.request?.data));

watch(
  () => props.request,
  () => {
    selectedChoices.value = [];
    jsonReply.value = "{}";
  },
);

function emitReply(payload: unknown) {
  emit("reply", payload);
}

function submitJson() {
  try {
    const parsed = JSON.parse(jsonReply.value);
    emitReply(parsed);
  } catch {
    alert("JSON 解析失败");
  }
}

function safeJson(value: unknown): string {
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}
</script>

<style scoped>
.panel {
  background: rgba(12, 18, 30, 0.72);
  border: 1px solid rgba(233, 237, 247, 0.12);
  border-radius: 12px;
  padding: 12px;
}

.empty {
  opacity: 0.75;
}

.meta {
  font-size: 13px;
  margin-bottom: 8px;
}

.btns {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 10px;
}

.choice-box {
  display: grid;
  gap: 8px;
  margin-bottom: 10px;
}

.check-item {
  display: flex;
  gap: 8px;
  align-items: center;
}

button {
  border: 1px solid rgba(233, 237, 247, 0.25);
  border-radius: 8px;
  background: rgba(20, 30, 48, 0.8);
  color: #e9edf7;
  padding: 8px 10px;
}

.json-box {
  display: grid;
  gap: 6px;
  margin-bottom: 10px;
}

textarea {
  width: 100%;
  border-radius: 8px;
  border: 1px solid rgba(233, 237, 247, 0.2);
  background: rgba(10, 14, 24, 0.8);
  color: #e9edf7;
  padding: 8px;
}

.raw {
  margin: 0;
  font-size: 12px;
  white-space: pre-wrap;
  background: rgba(233, 237, 247, 0.06);
  border: 1px solid rgba(233, 237, 247, 0.12);
  border-radius: 8px;
  padding: 8px;
}
</style>
