
import { defineConfig } from 'wxt';

export default defineConfig({
  modules: ['@wxt-dev/module-react'],

  manifest: {
    name: 'RAMify',
    description:
      'Intelligent browser memory management and JavaScript profiling.',
    version: '0.1.0',

    permissions: [
      'system.memory',
      'storage',
      'tabs',
      'alarms',
    ],

    action: {
      default_title: 'RAMify',
    },
  },
});
