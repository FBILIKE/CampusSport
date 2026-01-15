// pages/announcement/index.js
const app = getApp()
const request = require('../../utils/request.js')

Page({
  data: {
    announcements: [],
    currentAnnouncement: {},
    showAnnouncementModal: false,
    isLoading: false
  },

  onLoad(options) {
    this.loadAnnouncements()
  },

  onShow() {
    this.loadAnnouncements()
  },

  // 加载公告列表
  async loadAnnouncements() {
    this.setData({ isLoading: true })
    
    try {
      const result = await request({
        url: '/announcements',
        method: 'GET'
      })

      if (result.code === 200) {
        const announcements = result.data?.announcements || []
        this.setData({ 
          announcements: announcements,
          isLoading: false
        })
      } else {
        this.setData({ isLoading: false })
        wx.showToast({
          title: result.message || '加载公告失败',
          icon: 'none'
        })
      }
    } catch (error) {
      console.error('加载公告失败:', error)
      this.setData({ isLoading: false })
      wx.showToast({
        title: '网络错误，请重试',
        icon: 'none'
      })
    }
  },

  onPullDownRefresh() {
    this.loadAnnouncements().then(() => {
      wx.stopPullDownRefresh()
    })
  },

  // 查看公告详情
  onViewAnnouncement(e) {
    const announcement = e.currentTarget.dataset.announcement
    this.setData({
      currentAnnouncement: announcement,
      showAnnouncementModal: true
    })
  },

  // 手动刷新
  onManualRefresh() {
    wx.showLoading({ title: '刷新中...' })
    this.loadAnnouncements().finally(() => {
      wx.hideLoading()
    })
  },

  // 隐藏详情弹窗
  hideModal() {
    this.setData({ showAnnouncementModal: false })
  },

  // 阻止事件冒泡
  stopPropagation() {
    return
  },

  // 格式化时间
  formatTime(timeString) {
    if (!timeString) return ''
    
    try {
      const date = new Date(timeString)
      const now = new Date()
      const diff = now - date
      const minutes = Math.floor(diff / 60000)
      const hours = Math.floor(diff / 3600000)
      const days = Math.floor(diff / 86400000)
      
      if (minutes < 1) return '刚刚'
      if (minutes < 60) return `${minutes}分钟前`
      if (hours < 24) return `${hours}小时前`
      if (days < 7) return `${days}天前`
      
      const year = date.getFullYear()
      const month = (date.getMonth() + 1).toString().padStart(2, '0')
      const day = date.getDate().toString().padStart(2, '0')
      
      if (year === now.getFullYear()) {
        return `${month}-${day}`
      } else {
        return `${year}-${month}-${day}`
      }
    } catch (error) {
      return timeString
    }
  }
})