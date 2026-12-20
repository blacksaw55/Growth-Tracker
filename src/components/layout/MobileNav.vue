<script setup lang="ts">
import { NAV_ITEMS } from '@/router/navigation'
</script>

<template>
  <nav
    aria-label="Main"
    class="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-canvas/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-md"
  >
    <ul class="mx-auto grid max-w-md grid-cols-5">
      <li v-for="item in NAV_ITEMS" :key="item.name">
        <RouterLink
          :to="{ name: item.name }"
          class="group flex flex-col items-center gap-1 px-1 pb-2 pt-2.5 text-[11px] text-ink-faint transition-colors hover:text-ink-muted"
          exact-active-class="router-link-exact-active text-ink!"
        >
          <component
            :is="item.icon"
            class="size-5 transition-colors group-[.router-link-exact-active]:text-accent"
          />
          <span class="truncate">{{ item.shortLabel }}</span>
        </RouterLink>
      </li>
    </ul>
  </nav>
</template>
