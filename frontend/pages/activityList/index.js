const app = getApp()
const request = require('../../utils/request.js')

Page({
  data: {
    activityList: [],
    loading: true,
    hasMore: true,
    page: 1,
    limit: 10
  },

  onLoad(options) {
    this.loadJoinedActivities(true)
  },

  onShow() {
    // 页面显示时刷新数据，更新活动状态
    this.loadJoinedActivities(true)
  },

  // 计算活动状态
  getActivityStatus(activity) {
    const now = new Date()
    const activityTime = new Date(activity.activity_time)
    
    // 如果活动时间格式是字符串，需要转换
    let activityDate
    if (typeof activity.activity_time === 'string') {
      activityDate = new Date(activity.activity_time.replace(/-/g, '/'))
    } else {
      activityDate = activityTime
    }
    
    const timeDiff = activityDate.getTime() - now.getTime()
    const hoursDiff = timeDiff / (1000 * 60 * 60)
    
    // 活动已结束（超过2小时）
    if (hoursDiff < -2) {
      return {
        status: 'ended',
        statusText: '已结束',
        statusClass: 'ended'
      }
    }
    // 活动进行中（开始时间到结束时间+2小时）
    else if (hoursDiff <= 2 && hoursDiff >= -2) {
      return {
        status: 'ongoing',
        statusText: '进行中',
        statusClass: 'ongoing'
      }
    }
    // 活动即将开始（2小时内）
    else if (hoursDiff <= 2) {
      return {
        status: 'upcoming',
        statusText: '即将开始',
        statusClass: 'upcoming'
      }
    }
    // 活动未开始
    else {
      return {
        status: 'not_started',
        statusText: '未开始',
        statusClass: 'not-started'
      }
    }
  },

  loadJoinedActivities(reset = false) {
    if (reset) {
      this.setData({ 
        loading: true,
        page: 1,
        activityList: []
      })
    }

    const userInfo = app.globalData.userInfo
    if (!userInfo || !userInfo.id) {
      console.error('用户信息不存在')
      this.setData({ 
        loading: false,
        activityList: []
      })
      return
    }

    request({
      url: `/api/users/${userInfo.id}/joined-activities`,
      method: 'GET',
      data: {
        page: this.data.page,
        limit: this.data.limit
      }
    }).then(res => {
      console.log('参加的活动响应:', res)
      if (res.code === 200 && res.data) {
        const newActivities = (res.data.activities || []).map(item => {
          const statusInfo = this.getActivityStatus(item)
          return {
            id: item.id || 0,
            title: item.title || '未命名活动',
            sport_type: item.sport_type || '其他',
            description: item.description || '',
            location: item.location || '地点待定',
            activity_time: item.activity_time || '',
            max_participants: item.max_participants || 0,
            current_participants: item.current_participants || 0,
            organizer_name: item.organizer_name || '未知组织者',
            status: item.status || 'pending',
            statusText: statusInfo.statusText, // 使用计算的时间状态
            statusClass: statusInfo.statusClass,
            // 保留原始审核状态用于显示
            approvalStatus: item.status,
            approvalStatusText: item.statusText || '待审核'
          }
        })
        
        const activityList = reset ? newActivities : [...this.data.activityList, ...newActivities]
        
        const hasMore = res.data.pagination ? this.data.page < res.data.pagination.pages : false
        
        this.setData({ 
          activityList: activityList,
          hasMore: hasMore,
          loading: false
        })
      } else {
        this.setData({ 
          activityList: [],
          loading: false 
        })
        wx.showToast({
          title: res.message || '加载失败',
          icon: 'none'
        })
      }
    }).catch(err => {
      console.error('加载参加的活动失败:', err)
      wx.showToast({
        title: '加载失败',
        icon: 'none'
      })
      this.setData({ 
        activityList: [],
        loading: false
      })
    })
  },

  onViewActivityDetail(e) {
    const activityId = e.currentTarget.dataset.id
    if (activityId) {
      wx.navigateTo({
        url: `/pages/activityDetail/index?id=${activityId}`
      })
    }
  },

  onGoDiscover() {
    wx.switchTab({
      url: '/pages/index/index'
    })
  },

  onLoadMore() {
    if (!this.data.hasMore || this.data.loading) return
    
    this.setData({
      page: this.data.page + 1
    }, () => {
      this.loadJoinedActivities(false)
    })
  },

  onPullDownRefresh() {
    this.loadJoinedActivities(true)
    wx.stopPullDownRefresh()
  },

  onShareAppMessage() {
    return {
      title: '我参加的活动',
      path: '/pages/activityList/index'
    }
  }
})