// login.js
const app = getApp()

Page({
  data: {
    username: '',
    password: '',
    isLogging: false,
    backgroundImages: [
      '/images/background1.jpg',
      '/images/background2.jpg',
      '/images/background3.jpg',
      '/images/background4.jpg'
    ],
    currentBackgroundIndex: 0
  },

  onLoad() {
    console.log('登录页面加载')
    this.checkLoginStatus()
    
    // 从缓存加载背景图索引
    const savedBgIndex = wx.getStorageSync('backgroundIndex')
    if (savedBgIndex !== '') {
      this.setData({
        currentBackgroundIndex: savedBgIndex
      })
    }
  },

  checkLoginStatus() {
    const token = wx.getStorageSync('token')
    const userInfo = wx.getStorageSync('userInfo')
    
    if (token && userInfo) {
      console.log('检测到已登录，跳转到首页')
      app.globalData.userInfo = userInfo
      app.globalData.token = token
      app.globalData.isLoggedIn = true
      wx.switchTab({
        url: '/pages/index/index'
      })
    } else {
      console.log('未登录，显示登录页面')
    }
  },

  onUsernameInput(e) {
    this.setData({
      username: e.detail.value
    })
  },

  onPasswordInput(e) {
    this.setData({
      password: e.detail.value
    })
  },

  // 切换背景图
  onSwitchBackground() {
    const nextIndex = (this.data.currentBackgroundIndex + 1) % this.data.backgroundImages.length
    this.setData({
      currentBackgroundIndex: nextIndex
    })
    // 保存到缓存
    wx.setStorageSync('backgroundIndex', nextIndex)
    console.log('切换背景图，当前索引:', nextIndex)
  },

  async onLogin() {
    if (this.data.isLogging) return

    const { username, password } = this.data

    if (!username || !password) {
      wx.showToast({
        title: '请填写学号和密码',
        icon: 'none'
      })
      return
    }

    this.setData({ isLogging: true })

    try {
      const res = await new Promise((resolve, reject) => {
        wx.request({
          url: 'http://localhost:5000/api/login',
          method: 'POST',
          data: {
            username: username,
            password: password
          },
          header: {
            'content-type': 'application/json'
          },
          success: resolve,
          fail: reject
        })
      })

      console.log('登录完整响应:', res)
      console.log('状态码:', res.statusCode)
      console.log('响应数据:', res.data)

      // 检查响应数据是否存在
      if (!res.data) {
        throw new Error('服务器响应数据为空')
      }

      // 处理不同的响应格式
      if (res.statusCode === 200) {
        // 检查是否是成功的响应格式
        if (res.data.code === 200 && res.data.data) {
          // 格式1: {code: 200, message: '成功', data: userInfo}
          console.log('使用格式1 - 标准响应格式')
          const userInfo = res.data.data
          this.handleLoginSuccess(userInfo)
        } else if (res.data.id) {
          // 格式2: 直接返回用户信息 {id: 1, username: 'xxx', ...}
          console.log('使用格式2 - 直接用户信息格式')
          this.handleLoginSuccess(res.data)
        } else if (res.data.success && res.data.data) {
          // 格式3: {success: true, data: userInfo}
          console.log('使用格式3 - success格式')
          this.handleLoginSuccess(res.data.data)
        } else if (res.data.message === '登录成功' && res.data.data) {
          // 格式4: {message: '登录成功', data: userInfo}
          console.log('使用格式4 - message格式')
          this.handleLoginSuccess(res.data.data)
        } else {
          // 其他错误格式
          console.log('未知响应格式，尝试解析错误信息')
          const errorMsg = res.data.message || res.data.error || '登录失败，请检查响应格式'
          console.log('错误信息:', errorMsg)
          wx.showToast({
            title: errorMsg,
            icon: 'none',
            duration: 3000
          })
        }
      } else {
        // HTTP 状态码错误
        console.log('HTTP错误状态码:', res.statusCode)
        const errorMsg = this.getErrorMessage(res.statusCode, res.data)
        wx.showToast({
          title: errorMsg,
          icon: 'none',
          duration: 3000
        })
      }
    } catch (error) {
      console.error('登录捕获错误:', error)
      let errorMessage = '登录失败，请重试'
      
      if (error.errMsg) {
        console.log('错误errMsg:', error.errMsg)
        if (error.errMsg.includes('url not in domain list')) {
          errorMessage = '请在小程序开发工具中设置不校验域名'
        } else if (error.errMsg.includes('fail')) {
          errorMessage = '网络请求失败，请检查服务器是否启动'
        }
      }
      
      if (error.message) {
        console.log('错误message:', error.message)
        errorMessage = error.message
      }
      
      wx.showToast({
        title: errorMessage,
        icon: 'none',
        duration: 3000
      })
    } finally {
      this.setData({ isLogging: false })
    }
  },

  handleLoginSuccess(userInfo) {
    console.log('登录成功，用户信息:', userInfo)
    
    // 确保用户信息包含必要字段
    if (!userInfo || !userInfo.id) {
      console.error('用户信息不完整:', userInfo)
      wx.showToast({
        title: '用户信息不完整',
        icon: 'none'
      })
      return
    }
    
    // 补充缺失的字段
    const completeUserInfo = {
      id: userInfo.id,
      username: userInfo.username || this.data.username,
      nickname: userInfo.nickname || `用户${userInfo.id}`,
      department: userInfo.department || '未设置',
      skilled_sport: userInfo.skilled_sport || '未设置',
      level: userInfo.level || 'beginner',
      total_sport_duration: userInfo.total_sport_duration || 0,
      total_activities: userInfo.total_activities || 0,
      avatar: userInfo.avatar || '',
      is_banned: userInfo.is_banned || false
    }
    
    console.log('完整用户信息:', completeUserInfo)

    // 保存登录状态
    wx.setStorageSync('token', 'user_' + completeUserInfo.id)
    wx.setStorageSync('userInfo', completeUserInfo)
    
    // 更新全局数据
    app.globalData.userInfo = completeUserInfo
    app.globalData.token = 'user_' + completeUserInfo.id
    app.globalData.isLoggedIn = true

    wx.showToast({
      title: '登录成功',
      icon: 'success',
      duration: 1500
    })

    // 延迟跳转，让用户看到成功提示
    setTimeout(() => {
      wx.switchTab({
        url: '/pages/index/index'
      })
    }, 1500)
  },

  getErrorMessage(statusCode, data) {
    console.log('获取错误信息，状态码:', statusCode, '数据:', data)
    
    switch (statusCode) {
      case 400:
        return data?.message || '请求参数错误'
      case 401:
        return '用户名或密码错误'
      case 403:
        return '账号已被封禁'
      case 404:
        return '用户不存在'
      case 500:
        return '服务器内部错误'
      default:
        return data?.message || `网络错误 (${statusCode})`
    }
  },

  onRegister() {
    wx.navigateTo({
      url: '/pages/register/register'
    })
  },

  // 添加调试方法，查看当前存储状态
  onCheckStorage() {
    const token = wx.getStorageSync('token')
    const userInfo = wx.getStorageSync('userInfo')
    console.log('当前存储状态 - token:', token)
    console.log('当前存储状态 - userInfo:', userInfo)
    console.log('全局数据:', app.globalData)
    
    wx.showModal({
      title: '调试信息',
      content: `token: ${token}\nuserInfo: ${JSON.stringify(userInfo)}`,
      showCancel: false
    })
  }
})