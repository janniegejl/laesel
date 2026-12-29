<template>
  <BookIcon color="red" href="#add">
    <template #add>x</template>
    <template #fade="{ item }">{{ item }}</template>
  </BookIcon>
</template>

<style scoped>
#fade {
  color: transparent;
}
</style>
