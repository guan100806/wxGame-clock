const cloud = require('./utils/cloud.js');

App({
  onLaunch() {
    cloud.initCloud();
  },
  globalData: {
    appName: '停准这一秒'
  }
});
