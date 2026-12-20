<template>
  <div class="animate-pulse space-y-6" role="status" aria-live="polite">
    <span class="sr-only">Loading your data…</span>
    <div class="space-y-2">
      <div class="h-3.5 w-40 rounded bg-surface-3" />
      <div class="h-7 w-72 max-w-full rounded bg-surface-3" />
    </div>
    <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
      <div v-for="i in 4" :key="i" class="h-36 rounded-xl border border-line bg-surface" />
    </div>
    <div class="grid grid-cols-1 gap-4 lg:grid-cols-3 lg:gap-6">
      <div class="h-96 rounded-xl border border-line bg-surface" />
      <div class="h-96 rounded-xl border border-line bg-surface lg:col-span-2" />
    </div>
  </div>
</template>
