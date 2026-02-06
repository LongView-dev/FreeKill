<template>
  <section class="panel">
    <h3>事件流</h3>
    <div class="list">
      <article v-for="evt in events" :key="evt.seq" class="item">
        <div class="meta">#{{ evt.seq }} · {{ evt.command }} · {{ evt.isRequest ? 'request' : 'notify' }}</div>
        <pre>{{ safeJson(evt.data) }}</pre>
      </article>
    </div>
  </section>
</template>

<script setup lang="ts">
defineProps<{
  events: Array<{ seq: number; command: string; data: unknown; isRequest: boolean }>;
}>();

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

.list {
  display: grid;
  gap: 10px;
  max-height: 60vh;
  overflow: auto;
}

.item {
  background: rgba(233, 237, 247, 0.06);
  border: 1px solid rgba(233, 237, 247, 0.1);
  border-radius: 8px;
  padding: 8px;
}

.meta {
  font-size: 12px;
  opacity: 0.9;
}

pre {
  margin: 6px 0 0;
  font-size: 12px;
  white-space: pre-wrap;
}
</style>
