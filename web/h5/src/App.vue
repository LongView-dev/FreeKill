<template>
  <div class="app-root">
    <header class="topbar">FreeKill Web Private Room</header>
    <main class="page-wrap">
      <router-view />
    </main>
  </div>
</template>

<style scoped>
.app-root {
  min-height: 100vh;
  background: radial-gradient(circle at 20% 20%, #1a2c4e 0%, #0f172a 55%, #080d18 100%);
  color: #e9edf7;
  display: flex;
  flex-direction: column;
}

.topbar {
  padding: 12px 16px;
  font-size: 18px;
  font-weight: 700;
  letter-spacing: 0.4px;
  border-bottom: 1px solid rgba(233, 237, 247, 0.16);
  backdrop-filter: blur(6px);
}

.page-wrap {
  flex: 1;
  padding: 12px;
}
</style>
