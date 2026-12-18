/**
 * @fileoverview Vue 3 renderer entry point for nextCut.
 */
import { createApp } from 'vue';
import { createPinia } from 'pinia';
import App from './App.vue';
import { vuetify } from './plugins/vuetify.js';
import { i18n } from './plugins/i18n.js';
import { router } from './plugins/router.js';

const app = createApp(App);

app.use(createPinia());
app.use(vuetify);
app.use(i18n);
app.use(router);

app.mount('#app');
