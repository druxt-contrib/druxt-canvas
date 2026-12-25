<template>
  <div>
    <!-- Links between the example's pages, so a click shows how each page
         renders on client navigation. -->
    <header class="site-header">
      <NuxtLink to="/">Saved page</NuxtLink>
      <NuxtLink to="/external">Code components</NuxtLink>
      <NuxtLink to="/backend">By uuid</NuxtLink>
      <NuxtLink to="/canvas-demo">By path</NuxtLink>
    </header>
    <NuxtPage />
  </div>
</template>
