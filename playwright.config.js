import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir:'tests/e2e',
  fullyParallel:true,
  workers:3,
  reporter:'list',
  timeout:35000,
  use:{baseURL:'http://127.0.0.1:4372',viewport:{width:1512,height:900},trace:'retain-on-failure'},
  projects:[{name:'Chromium',use:{browserName:'chromium'}},{name:'Firefox',use:{browserName:'firefox'}},{name:'WebKit',use:{browserName:'webkit'}}],
  webServer:{command:'npm run preview -- --port 4372 --strictPort --bypass-lock',url:'http://127.0.0.1:4372',reuseExistingServer:false}
});
