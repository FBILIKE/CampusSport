// utils/request.js
const baseURL = 'http://127.0.0.1:5000'

const request = (options) => {
  return new Promise((resolve, reject) => {
    const token = wx.getStorageSync('token')
    
    // 处理URL - 确保以 /api 开头
    let url = options.url
    if (!url.startsWith('/api/')) {
      if (url.startsWith('/')) {
        url = '/api' + url  // 如果以 / 开头，前面加上 /api
      } else {
        url = '/api/' + url  // 如果没以 / 开头，加上 /api/
      }
    }
    
    const fullURL = baseURL + url
    console.log('🌐 完整请求URL:', fullURL)
    
    wx.request({
      url: fullURL,
      method: options.method || 'GET',
      data: options.data || {},
      header: {
        'content-type': 'application/json',
        'Authorization': token ? `Bearer ${token}` : ''
      },
      success(res) {
        console.log('📨 响应状态码:', res.statusCode)
        console.log('📨 响应数据:', res.data)
        
        if (res.statusCode === 200) {
          resolve(res.data)
        } else if (res.statusCode === 401) {
          // token 失效，跳转到登录页
          wx.removeStorageSync('token')
          wx.removeStorageSync('userInfo')
          getApp().globalData.userInfo = null
          wx.redirectTo({ url: '/pages/login/login' })
          reject(res)
        } else {
          reject(res)
        }
      },
      fail(err) {
        console.error('❌ 请求失败:', err)
        reject(err)
      }
    })
  })
}

module.exports = request