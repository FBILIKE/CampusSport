// app.js
App({
  globalData: {
    userInfo: null,
    token: null,
    isLoggedIn: false,
    baseURL: 'http://127.0.0.1:5000' // 新增baseURL配置
  },

  onLaunch() {
    console.log('小程序启动')
    console.log('当前baseURL:', this.globalData.baseURL) // 打印baseURL
    
    // 检查本地存储的登录状态
    try {
      const token = wx.getStorageSync('token')
      const userInfo = wx.getStorageSync('userInfo')
      
      if (token && userInfo) {
        this.globalData.userInfo = userInfo
        this.globalData.token = token
        this.globalData.isLoggedIn = true
        console.log('自动登录成功:', userInfo)
      } else {
        console.log('需要用户登录')
      }
    } catch (error) {
      console.error('自动登录失败:', error)
    }
  },

  // 提供一个全局方法来获取用户信息
  getUserInfo() {
    return this.globalData.userInfo
  },

  // 设置用户信息
  setUserInfo(userInfo, token) {
    this.globalData.userInfo = userInfo
    this.globalData.token = token
    this.globalData.isLoggedIn = true
    
    // 保存到本地存储
    try {
      wx.setStorageSync('userInfo', userInfo)
      wx.setStorageSync('token', token)
    } catch (error) {
      console.error('保存用户信息失败:', error)
    }
  }
})