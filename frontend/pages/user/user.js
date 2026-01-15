// pages/user/user.js
const app = getApp()
const request = require('../../utils/request.js')

Page({
  data: {
    userInfo: null,
    stats: {
      totalActivities: 0,
      totalDuration: 0,
      createdActivities: 0
    },
    recentActivities: [],
    displayLevel: '未设置'
  },

  onLoad() {
    console.log('个人页面加载，全局用户信息:', app.globalData.userInfo)
    this.loadUserData()
  },

  onShow() {
    console.log('个人页面显示，重新加载数据')
    this.loadUserData()
  },

  onPullDownRefresh() {
    this.loadUserData().then(() => {
      wx.stopPullDownRefresh()
    })
  },

  loadUserData() {
    if (!app.globalData.userInfo) {
      wx.redirectTo({ url: '/pages/login/index' })
      return Promise.resolve()
    }

    console.log('加载用户数据，当前用户ID:', app.globalData.userInfo.id)
    
    // 先设置基础用户信息，并立即处理等级显示
    const userInfo = this.processUserInfo(app.globalData.userInfo)
    const displayLevel = this.getLevelText(userInfo.level)
    
    this.setData({ 
      userInfo: userInfo,
      displayLevel: displayLevel
    })
    
    console.log('初始等级处理结果:', {
      原始level: userInfo.level,
      处理后: displayLevel
    })
    
    return Promise.all([
      this.loadUserDetail(),
      this.loadUserStats(),
      this.loadRecentActivities()
    ])
  },

  // 新增：处理用户信息中的图片路径
  processUserInfo(userInfo) {
    if (!userInfo) return userInfo
    
    const processed = {...userInfo}
    
    // 处理头像路径
    if (processed.avatar) {
      // 如果是临时路径，设置为默认头像
      if (processed.avatar.startsWith('tmp/') || processed.avatar.startsWith('http://tmp/')) {
        console.log('检测到临时头像路径，使用默认头像:', processed.avatar)
        processed.avatar = '/images/default-avatar.png'
      }
      // 如果是相对路径，添加基础URL
      else if (processed.avatar.startsWith('/avatars/')) {
        processed.avatar = app.globalData.baseURL + processed.avatar
      }
      // 如果已经是完整URL，保持不变
      else if (processed.avatar.startsWith('http')) {
        // 已经是完整URL，不做处理
      }
      // 其他情况使用默认头像
      else {
        processed.avatar = '/images/default-avatar.png'
      }
    } else {
      processed.avatar = '/images/default-avatar.png'
    }
    
    return processed
  },

  // 加载详细用户信息
  loadUserDetail() {
    return request({
      url: `/users/${app.globalData.userInfo.id}`,
      method: 'GET'
    }).then(res => {
      console.log('用户详细信息响应:', res)
      if (res.code === 200 && res.data) {
        const processedUserInfo = this.processUserInfo(res.data)
        const displayLevel = this.getLevelText(processedUserInfo.level)
        
        console.log('更新后等级处理结果:', {
          原始level: processedUserInfo.level,
          处理后: displayLevel
        })
        
        this.setData({ 
          userInfo: processedUserInfo,
          displayLevel: displayLevel
        })
        
        // 更新全局用户信息（也处理图片路径）
        app.globalData.userInfo = processedUserInfo
        
        // 保存到本地存储
        wx.setStorageSync('userInfo', processedUserInfo)
      }
    }).catch(err => {
      console.error('加载用户详细信息失败:', err)
    })
  },

  // 其他方法保持不变...
  loadUserStats() {
    return request({
      url: `/users/${app.globalData.userInfo.id}/stats`,
      method: 'GET'
    }).then(res => {
      if (res.code === 200) {
        this.setData({ stats: res.data })
      } else {
        this.setData({
          stats: {
            totalActivities: 0,
            totalDuration: 0,
            createdActivities: 0
          }
        })
      }
    }).catch(err => {
      console.error('加载用户统计失败:', err)
      this.setData({
        stats: {
          totalActivities: 0,
          totalDuration: 0,
          createdActivities: 0
        }
      })
    })
  },

  loadRecentActivities() {
    return request({
      url: `/users/${app.globalData.userInfo.id}/activities`,
      method: 'GET'
    }).then(res => {
      console.log('最近活动数据:', res)
      if (res.code === 200) {
        // 只显示最近3条，并格式化日期
        const formattedActivities = res.data.slice(0, 3).map(activity => ({
          ...activity,
          activity_time: this.formatActivityTime(activity.activity_time)
        }))
        this.setData({ recentActivities: formattedActivities })
      } else {
        this.setData({ recentActivities: [] })
      }
    }).catch(err => {
      console.error('加载最近活动失败:', err)
      this.setData({ recentActivities: [] })
    })
  },

  // 格式化活动时间
  formatActivityTime(timeString) {
    if (!timeString) return '未知时间'
    
    try {
      const date = new Date(timeString)
      if (isNaN(date.getTime())) return timeString
      
      const month = (date.getMonth() + 1).toString().padStart(2, '0')
      const day = date.getDate().toString().padStart(2, '0')
      const hours = date.getHours().toString().padStart(2, '0')
      const minutes = date.getMinutes().toString().padStart(2, '0')
      
      return `${month}-${day} ${hours}:${minutes}`
    } catch (error) {
      return timeString
    }
  },

  // ==================== 事件处理方法 ====================
  
  // 查看我的活动
  onViewMyActivities() {
    wx.navigateTo({
      url: '/pages/activityCreate/index?type=my'
    })
  },

  onViewinActivity(){
    wx.navigateTo({
      url:'/pages/activityList/index?type=joined'
    })
  },

  // 查看运动记录列表
  onViewSportRecords() {
    wx.navigateTo({
      url: '/pages/sportRecord/list'
    })
  },

  // 查看活动详情
  onViewActivityDetail(e) {
    const activityId = e.currentTarget.dataset.id
    if (activityId) {
      wx.navigateTo({
        url: `/pages/activityDetail/index?id=${activityId}`
      })
    }
  },
  // 举报中心
  onReportCenter() {
    wx.navigateTo({
      url: '/pages/reportlist/index'
    })
  },

  // 其他方法保持不变...
  onManageFriends() {
    wx.navigateTo({
      url: '/pages/friends/index'
    })
  },

  onAddSportRecord() {
    wx.navigateTo({
      url: '/pages/sportRecord/create'
    })
  },

  onViewRankings() {
    wx.navigateTo({
      url: '/pages/ranking/index'
    })
  },

  onEditProfile() {
    wx.navigateTo({
      url: '/pages/user/edit'
    })
  },

  onLogout() {
    wx.showModal({
      title: '提示',
      content: '确定要退出登录吗？',
      success: (res) => {
        if (res.confirm) {
          app.globalData.userInfo = null
          app.globalData.token = null
          wx.clearStorageSync()
          wx.reLaunch({
            url: '/pages/login/index'
          })
        }
      }
    })
  },

  // 改进的等级转换方法
  getLevelText(level) {
    console.log('getLevelText 输入:', level, '类型:', typeof level)
    
    if (level === null || level === undefined || level === '') {
      return '未设置'
    }
    
    // 转换为字符串并清理
    const levelStr = String(level).toLowerCase().trim()
    console.log('清理后的level:', levelStr)
    
    const levelMap = {
      'beginner': '初级',
      'intermediate': '中级', 
      'advanced': '高级',
      'expert': '专家',
      'professional': '专业',
      'primary': '初级',
      'middle': '中级',
      'senior': '高级',
      '初级': '初级',
      '中级': '中级',
      '高级': '高级',
      '专家': '专家',
      '专业': '专业',
      '1': '初级',
      '2': '中级',
      '3': '高级',
      '4': '专家',
      '5': '专业',
      'novice': '初级',
      'amateur': '中级',
      'pro': '专业'
    }
    
    const result = levelMap[levelStr] || level || '未设置'
    console.log('等级转换结果:', result)
    return result
  },

  onShareAppMessage() {
    return {
      title: `${this.data.userInfo.nickname}的运动主页`,
      path: `/pages/user/user?id=${this.data.userInfo.id}`,
      imageUrl: this.data.userInfo.avatar || '/images/share-default.png'
    }
  },

  onShareTimeline() {
    return {
      title: `${this.data.userInfo.nickname}的运动主页`,
      imageUrl: this.data.userInfo.avatar || '/images/share-default.png'
    }
  },

  onImageError(e) {
    console.log('图片加载失败:', e.detail.errMsg)
    // 设置默认头像
    this.setData({
      'userInfo.avatar': '/images/default-avatar.png'
    })
    
    // 同时更新全局和本地存储
    if (app.globalData.userInfo) {
      app.globalData.userInfo.avatar = '/images/default-avatar.png'
    }
    const localUserInfo = wx.getStorageSync('userInfo')
    if (localUserInfo) {
      localUserInfo.avatar = '/images/default-avatar.png'
      wx.setStorageSync('userInfo', localUserInfo)
    }
  },

  // 调试方法：检查用户信息
  onDebugUserInfo() {
    console.log('=== 用户信息调试 ===')
    console.log('当前用户信息:', this.data.userInfo)
    console.log('全局用户信息:', app.globalData.userInfo)
    console.log('本地存储用户信息:', wx.getStorageSync('userInfo'))
    console.log('显示等级:', this.data.displayLevel)
    
    // 测试等级转换
    const testLevels = [null, undefined, '', 'beginner', '1', '中级', 'unknown']
    testLevels.forEach(level => {
      console.log(`测试 "${level}":`, this.getLevelText(level))
    })
  }
})