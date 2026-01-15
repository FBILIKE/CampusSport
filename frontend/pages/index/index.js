// index.js - 修复版本
const app = getApp()

Page({
  data: {
    userInfo: null,
    activities: [],
    filteredActivities: [],
    isLoading: true,
    loadError: false,
    showCreateMenu: false,
    
    // 搜索和筛选条件
    searchKeyword: '',
    selectedSportType: '',
    selectedLevel: '',
    selectedTimeRange: '',
    selectedLocation: '',
    
    // 筛选选项
    sportTypes: ['全部', '跑步', '篮球', '足球', '羽毛球', '乒乓球', '健身', '骑行', '网球', '其他'],
    levels: ['全部', '初级', '中级', '高级', '专家', '专业'],
    timeRanges: ['全部', '今天', '明天', '本周', '本月', '三个月'],
    locations: ['全部', '操场', '体育馆', '篮球场', '足球场',  '健身房', '网球场', '羽毛球场', '其他'],
    
    // 新增：提醒相关数据
    hasNewNotification: false,
    latestNotification: null
  },

  onLoad() {
    console.log('首页加载')
    this.checkLoginStatus()
  },

  onShow() {
    this.checkLoginStatus()
    if (app.globalData.isLoggedIn) {
      this.loadActivities()
      // 新增：每次显示页面时检查提醒
      this.checkMatchNotifications()
    }
  },

  checkLoginStatus() {
    const token = wx.getStorageSync('token')
    const userInfo = wx.getStorageSync('userInfo')
    
    if (token && userInfo) {
      console.log('用户已登录:', userInfo)
      this.setData({
        userInfo: userInfo
      })
      app.globalData.userInfo = userInfo
      app.globalData.token = token
      app.globalData.isLoggedIn = true
    } else {
      console.log('用户未登录，跳转到登录页')
      wx.redirectTo({
        url: '/pages/login/login'
      })
    }
  },

  // ==================== 新增：匹配提醒功能 ====================

  // 检查匹配提醒
  checkMatchNotifications() {
    const userInfo = app.globalData.userInfo
    if (!userInfo || !userInfo.id) {
      console.log('用户未登录，跳过检查提醒')
      return
    }
    
    console.log('开始检查匹配提醒，用户ID:', userInfo.id)
    
    wx.request({
      url: 'http://localhost:5000/api/notifications/match/latest',
      method: 'GET',
      data: {
        user_id: userInfo.id
      },
      success: (res) => {
        console.log('匹配提醒响应:', res)
        
        if (res.data && res.data.code === 200) {
          if (res.data.data.has_notification && res.data.data.notification) {
            console.log('发现新提醒:', res.data.data.notification)
            this.setData({
              hasNewNotification: true,
              latestNotification: res.data.data.notification
            })
            // 显示提醒弹窗
            this.showMatchNotification(res.data.data.notification)
          } else {
            console.log('没有新的匹配提醒')
            this.setData({
              hasNewNotification: false,
              latestNotification: null
            })
          }
        } else {
          console.log('获取提醒失败:', res.data?.message)
        }
      },
      fail: (err) => {
        console.error('检查匹配提醒失败:', err)
      }
    })
  },

  // 显示匹配提醒弹窗
  showMatchNotification(notification) {
    console.log('显示匹配提醒弹窗:', notification)
    
    // 格式化时间
    const formatTime = (timeString) => {
      if (!timeString) return '时间待定'
      try {
        const date = new Date(timeString)
        return date.toLocaleString('zh-CN', {
          month: '2-digit',
          day: '2-digit',
          hour: '2-digit',
          minute: '2-digit'
        })
      } catch (e) {
        return timeString
      }
    }

    wx.showModal({
      title: '🎯 发现匹配的活动！',
      content: `您擅长的运动 "${notification.sport_type}" 有新活动发布：
      
活动：${notification.activity_title}
时间：${formatTime(notification.activity_time)}
地点：${notification.activity_location || '地点待定'}
发起人：${notification.creator_nickname || '未知用户'}`,
      confirmText: '查看活动',
      cancelText: '稍后再说',
      success: (res) => {
        if (res.confirm) {
          // 用户点击"查看活动"，标记为已读并跳转
          this.markNotificationAsRead(notification.id)
          wx.navigateTo({
            url: `/pages/activityDetail/index?id=${notification.activity_id}`
          })
        } else {
          // 用户点击"稍后再说"，只关闭弹窗，不标记为已读
          console.log('用户选择稍后查看提醒')
        }
        // 无论用户选择什么，都清除提醒状态
        this.setData({
          hasNewNotification: false,
          latestNotification: null
        })
      },
      fail: (err) => {
        console.error('显示提醒弹窗失败:', err)
        this.setData({
          hasNewNotification: false,
          latestNotification: null
        })
      }
    })
  },

  // 标记通知为已读
  markNotificationAsRead(notificationId) {
    const userInfo = app.globalData.userInfo
    if (!userInfo || !userInfo.id) return
    
    wx.request({
      url: 'http://localhost:5000/api/notifications/match/mark-read',
      method: 'POST',
      header: {
        'content-type': 'application/json'
      },
      data: {
        user_id: userInfo.id,
        notification_ids: [notificationId]
      },
      success: (res) => {
        console.log('标记提醒为已读成功:', res)
      },
      fail: (err) => {
        console.error('标记提醒为已读失败:', err)
      }
    })
  },

  // 手动检查提醒（点击🔔按钮）- 修改为跳转到提醒页面
  onCheckNotifications() {
    // 直接跳转到提醒页面
    wx.navigateTo({
      url: '/pages/notifications/index'
    })
  },

  // ==================== 活动加载功能 ====================

  async loadActivities() {
    try {
      this.setData({ 
        isLoading: true,
        loadError: false 
      })
      
      const res = await new Promise((resolve, reject) => {
        wx.request({
          url: 'http://localhost:5000/api/activities',
          method: 'GET',
          header: {
            'content-type': 'application/json'
          },
          success: resolve,
          fail: reject
        })
      })
  
      console.log('活动数据完整响应:', res)
      console.log('活动数据状态码:', res.statusCode)
      console.log('活动数据内容:', res.data)
  
      if (!res.data) {
        throw new Error('服务器响应数据为空')
      }
  
      if (res.statusCode === 200) {
        let activitiesData = []
        
        if (res.data.code === 200 && Array.isArray(res.data.data)) {
          console.log('使用标准响应格式，活动数量:', res.data.data.length)
          activitiesData = res.data.data
        } else if (Array.isArray(res.data)) {
          console.log('使用直接数组格式，活动数量:', res.data.length)
          activitiesData = res.data
        } else {
          console.warn('未知的响应格式:', res.data)
          throw new Error('未知的响应格式')
        }
  
        // 处理活动数据
        const processedActivities = await this.processActivities(activitiesData)
  
        this.setData({
          activities: processedActivities,
          filteredActivities: processedActivities
        })
        
        console.log('成功加载活动数量:', processedActivities.length)
        
      } else {
        const errorMsg = res.data?.message || `HTTP ${res.statusCode}: 请求失败`
        console.error('HTTP错误:', errorMsg)
        throw new Error(errorMsg)
      }
    } catch (error) {
      console.error('加载活动错误:', error)
      this.setData({ 
        loadError: true 
      })
      wx.showToast({
        title: '加载活动失败: ' + error.message,
        icon: 'none',
        duration: 3000
      })
    } finally {
      this.setData({ isLoading: false })
    }
  },

  // 处理活动数据
  async processActivities(activitiesData) {
    const processedActivities = []
    
    // 获取所有创建者ID
    const creatorIds = []
    for (let i = 0; i < activitiesData.length; i++) {
      const activity = activitiesData[i]
      if (activity.creator_id && !creatorIds.includes(activity.creator_id)) {
        creatorIds.push(activity.creator_id)
      }
    }
    
    // 获取创建者信息
    const creatorInfoMap = await this.getCreatorsInfo(creatorIds)
    
    // 处理每个活动
    for (let i = 0; i < activitiesData.length; i++) {
      const activity = activitiesData[i]
      console.log('处理活动数据:', activity)
      
      const statusInfo = this.getActivityStatus(activity)
      
      // 获取创建者信息
      let creatorInfo = {
        nickname: activity.creator_nickname || '未知用户',
        level: '未设置',
        displayLevel: '未设置'
      }
      
      if (activity.creator_id && creatorInfoMap[activity.creator_id]) {
        const userData = creatorInfoMap[activity.creator_id]
        creatorInfo = {
          nickname: userData.nickname || activity.creator_nickname || '未知用户',
          level: userData.level || '未设置',
          displayLevel: this.convertLevelToChinese(userData.level)
        }
      }
      
      processedActivities.push({
        id: activity.id || 0,
        title: activity.title || '未命名活动',
        sport_type: activity.sport_type || '未知运动',
        activity_time: this.formatActivityTime(activity.activity_time),
        location: activity.location || '地点待定',
        max_participants: activity.max_participants || 0,
        current_participants: activity.current_participants || 0,
        status: activity.status || 'approved',
        status_text: statusInfo.text,
        status_class: statusInfo.class,
        creator_id: activity.creator_id || 0,
        description: activity.description || '',
        creator_info: creatorInfo
      })
    }
    
    return processedActivities
  },

  // 批量获取创建者信息
  async getCreatorsInfo(creatorIds) {
    if (!creatorIds || creatorIds.length === 0) return {}
    
    const creatorInfoMap = {}
    const promises = []
    
    // 为每个创建者创建请求
    for (let i = 0; i < creatorIds.length; i++) {
      const creatorId = creatorIds[i]
      const promise = new Promise((resolve) => {
        wx.request({
          url: `http://localhost:5000/api/users/${creatorId}`,
          method: 'GET',
          header: {
            'content-type': 'application/json'
          },
          success: (res) => {
            console.log(`获取用户 ${creatorId} 信息响应:`, res)
            if (res.statusCode === 200 && res.data) {
              let userData = res.data
              // 处理不同的响应格式
              if (userData.code === 200 && userData.data) {
                userData = userData.data
              }
              creatorInfoMap[creatorId] = userData
            } else {
              console.warn(`获取用户 ${creatorId} 信息失败，状态码: ${res.statusCode}`)
            }
            resolve()
          },
          fail: (err) => {
            console.warn(`获取用户 ${creatorId} 信息请求失败:`, err)
            resolve()
          }
        })
      })
      promises.push(promise)
    }
    
    // 等待所有请求完成
    await Promise.all(promises)
    console.log('创建者信息映射:', creatorInfoMap)
    return creatorInfoMap
  },

  // 等级转换为中文
  convertLevelToChinese(level) {
    if (!level || level === '未设置') return '未设置'
    
    const levelStr = String(level).toLowerCase().trim()
    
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
      'pro': '专业',
      'lv1': '初级',
      'lv2': '中级',
      'lv3': '高级',
      'lv4': '专家',
      'lv5': '专业',
      'uv1': '初级',
      'uv2': '中级', 
      'uv3': '高级',
      'uv4': '专家',
      'uv5': '专业'
    }
    
    return levelMap[levelStr] || level || '未设置'
  },

  // ==================== 筛选方法 ====================
  
  // 选择运动类型
  onSelectSportType(e) {
    const sportType = e.currentTarget.dataset.type
    this.setData({
      selectedSportType: sportType === '全部' ? '' : sportType
    })
    this.filterActivities()
  },

  // 选择运动水平
  onSelectLevel(e) {
    const level = e.currentTarget.dataset.level
    this.setData({
      selectedLevel: level === '全部' ? '' : level
    })
    this.filterActivities()
  },

  // 选择活动时间范围
  onSelectTimeRange(e) {
    const timeRange = e.currentTarget.dataset.time
    this.setData({
      selectedTimeRange: timeRange === '全部' ? '' : timeRange
    })
    this.filterActivities()
  },

  // 选择活动地点
  onSelectLocation(e) {
    const location = e.currentTarget.dataset.location
    this.setData({
      selectedLocation: location === '全部' ? '' : location
    })
    this.filterActivities()
  },

  // 搜索输入
  onSearchInput(e) {
    this.setData({
      searchKeyword: e.detail.value
    })
    this.filterActivities()
  },

  // 清除搜索
  onClearSearch() {
    this.setData({
      searchKeyword: ''
    })
    this.filterActivities()
  },

  // 移除筛选条件
  onRemoveFilter(e) {
    const type = e.currentTarget.dataset.type
    console.log('移除筛选条件:', type)
    
    switch (type) {
      case 'sport':
        this.setData({ selectedSportType: '' })
        break
      case 'level':
        this.setData({ selectedLevel: '' })
        break
      case 'time':
        this.setData({ selectedTimeRange: '' })
        break
      case 'location':
        this.setData({ selectedLocation: '' })
        break
    }
    
    this.filterActivities()
  },

  // 清除所有筛选条件
  onClearAllFilters() {
    this.setData({
      selectedSportType: '',
      selectedLevel: '',
      selectedTimeRange: '',
      selectedLocation: ''
    })
    this.filterActivities()
  },

  // 筛选活动
  filterActivities() {
    const { activities, searchKeyword, selectedSportType, selectedLevel, selectedTimeRange, selectedLocation } = this.data
    
    console.log('开始筛选，等级条件:', selectedLevel)
    
    let filtered = []
    for (let i = 0; i < activities.length; i++) {
      const activity = activities[i]
      let match = true
      
      // 搜索关键词筛选
      if (searchKeyword) {
        const keyword = searchKeyword.toLowerCase()
        const titleMatch = activity.title.toLowerCase().includes(keyword)
        const descMatch = activity.description.toLowerCase().includes(keyword)
        const locationMatch = activity.location.toLowerCase().includes(keyword)
        if (!titleMatch && !descMatch && !locationMatch) {
          match = false
        }
      }
      
      // 运动类型筛选
      if (match && selectedSportType && activity.sport_type !== selectedSportType) {
        match = false
      }
      
      // 运动水平筛选 - 基于创建者的显示等级
      if (match && selectedLevel) {
        const creatorDisplayLevel = activity.creator_info?.displayLevel || '未设置'
        
        console.log('等级筛选检查:', {
          活动标题: activity.title,
          筛选条件: selectedLevel,
          创建者显示等级: creatorDisplayLevel,
          是否匹配: creatorDisplayLevel === selectedLevel
        })
        
        if (creatorDisplayLevel !== selectedLevel) {
          match = false
        }
      }
      
      // 活动时间筛选
      if (match && selectedTimeRange && activity.activity_time) {
        const activityTime = new Date(activity.activity_time)
        const now = new Date()
        
        switch (selectedTimeRange) {
          case '今天':
            const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
            const activityDate = new Date(activityTime.getFullYear(), activityTime.getMonth(), activityTime.getDate())
            if (activityDate.getTime() !== today.getTime()) match = false
            break
          case '明天':
            const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
            const activityDate2 = new Date(activityTime.getFullYear(), activityTime.getMonth(), activityTime.getDate())
            if (activityDate2.getTime() !== tomorrow.getTime()) match = false
            break
          case '本周':
            const startOfWeek = new Date(now.setDate(now.getDate() - now.getDay()))
            const endOfWeek = new Date(startOfWeek)
            endOfWeek.setDate(endOfWeek.getDate() + 6)
            if (activityTime < startOfWeek || activityTime > endOfWeek) match = false
            break
          case '本月':
            const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1)
            const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0)
            if (activityTime < startOfMonth || activityTime > endOfMonth) match = false
            break
          case '三个月':
            const threeMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 3, now.getDate())
            if (activityTime < threeMonthsAgo || activityTime > now) match = false
            break
        }
      }
      
      // 活动地点筛选
      if (match && selectedLocation && activity.location !== selectedLocation) {
        match = false
      }
      
      if (match) {
        filtered.push(activity)
      }
    }
    
    this.setData({
      filteredActivities: filtered
    })
    
    console.log('筛选结果:', {
      总活动数: activities.length,
      筛选后: filtered.length,
      搜索关键词: searchKeyword,
      运动类型: selectedSportType,
      运动水平: selectedLevel,
      活动时间: selectedTimeRange,
      活动地点: selectedLocation
    })
  },

  // 格式化活动时间
  formatActivityTime(timeString) {
    if (!timeString) return '时间待定'
    
    try {
      let date
      if (typeof timeString === 'string') {
        date = new Date(timeString.replace('Z', '+00:00'))
      } else {
        date = new Date(timeString)
      }
      
      if (isNaN(date.getTime())) {
        return timeString
      }
      
      const now = new Date()
      const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
      const activityDate = new Date(date.getFullYear(), date.getMonth(), date.getDate())
      
      const timeDiff = activityDate - today
      const daysDiff = timeDiff / (1000 * 60 * 60 * 24)
      
      let dateStr = ''
      if (daysDiff === 0) {
        dateStr = '今天'
      } else if (daysDiff === 1) {
        dateStr = '明天'
      } else if (daysDiff === 2) {
        dateStr = '后天'
      } else {
        dateStr = `${date.getMonth() + 1}月${date.getDate()}日`
      }
      
      const timeStr = `${date.getHours().toString().padStart(2, '0')}:${date.getMinutes().toString().padStart(2, '0')}`
      
      return `${dateStr} ${timeStr}`
    } catch (e) {
      console.error('时间格式化错误:', e)
      return timeString
    }
  },

  // 获取活动状态
  getActivityStatus(activity) {
    const now = new Date()
    let activityTime
    
    try {
      if (typeof activity.activity_time === 'string') {
        activityTime = new Date(activity.activity_time.replace('Z', '+00:00'))
      } else {
        activityTime = new Date(activity.activity_time)
      }
    } catch (e) {
      console.error('解析活动时间错误:', e)
      activityTime = new Date()
    }
    
    if (activity.status === 'ended') {
      return {
        text: '已结束',
        class: 'ended'
      }
    }
    
    if (activity.status === 'pending') {
      return {
        text: '待审核',
        class: 'pending'
      }
    }
    
    if (activity.status === 'approved') {
      if (activityTime < now) {
        return {
          text: '已结束',
          class: 'ended'
        }
      } else {
        return {
          text: '进行中',
          class: 'approved'
        }
      }
    }
    
    return {
      text: '未知',
      class: 'unknown'
    }
  },

  // ==================== 创建活动相关方法 ====================
  
  // 显示/隐藏创建菜单
  onToggleCreateMenu() {
    this.setData({
      showCreateMenu: !this.data.showCreateMenu
    })
  },

  // 创建运动活动
  onCreateActivity() {
    this.setData({ showCreateMenu: false })
    wx.navigateTo({
      url: '/pages/activityCreate/index'
    })
  },

  // 查看我的活动
  onViewMyActivities() {
    this.setData({ showCreateMenu: false })
    wx.navigateTo({
      url: '/pages/activityCreate/index?type=my'
    })
  },

  // 跳转到公告页面
  goToAnnouncements() {
    wx.navigateTo({
      url: '/pages/announcement/index'
    })
  },

  // 关闭创建菜单
  onCloseCreateMenu() {
    this.setData({ showCreateMenu: false })
  },

  // 点击活动项
  onActivityTap(e) {
    const activityId = e.currentTarget.dataset.id
    console.log('点击活动，ID:', activityId)
    
    if (activityId) {
      wx.navigateTo({
        url: `/pages/activityDetail/index?id=${activityId}`
      })
    } else {
      console.error('活动ID为空')
      wx.showToast({
        title: '活动信息错误',
        icon: 'none'
      })
    }
  },

  onRetryLoad() {
    this.loadActivities()
  },

  onPullDownRefresh() {
    this.loadActivities().then(() => {
      wx.stopPullDownRefresh()
    }).catch(() => {
      wx.stopPullDownRefresh()
    })
  }
})