// pages/activityStatus/index.js
const app = getApp()
const request = require('../../utils/request.js')

Page({
  data: {
    activityId: null,
    activity: null,
    status: 'pending', // pending, approved, rejected
    statusText: '审核中',
    statusDesc: '您的活动正在等待管理员审核',
    checkInterval: null
  },

  onLoad(options) {
    this.activityId = options.id
    if (this.activityId) {
      this.loadActivityStatus()
      // 每30秒检查一次状态
      this.setData({
        checkInterval: setInterval(() => {
          this.loadActivityStatus()
        }, 30000)
      })
    }
  },

  onUnload() {
    if (this.data.checkInterval) {
      clearInterval(this.data.checkInterval)
    }
  },

  loadActivityStatus() {
    request({
      url: `/activities/${this.activityId}`,
      method: 'GET'
    }).then(res => {
      if (res.code === 200) {
        const activity = res.data
        let statusText, statusDesc
        
        switch (activity.status) {
          case 'pending':
            statusText = '审核中'
            statusDesc = '您的活动正在等待管理员审核，请耐心等待'
            break
          case 'approved':
            statusText = '审核通过'
            statusDesc = '您的活动已通过审核，现在可以接受报名了！'
            break
          case 'rejected':
            statusText = '审核未通过'
            statusDesc = '您的活动未通过审核，请联系管理员了解详情'
            break
          case 'ended':
            statusText = '已结束'
            statusDesc = '活动已结束'
            break
          default:
            statusText = '未知状态'
            statusDesc = '活动状态异常'
        }
        
        this.setData({
          activity: activity,
          status: activity.status,
          statusText: statusText,
          statusDesc: statusDesc
        })
        
        // 如果审核通过，停止轮询
        if (activity.status === 'approved') {
          clearInterval(this.data.checkInterval)
        }
      }
    })
  },

  onViewActivity() {
    if (this.data.activity) {
      wx.navigateTo({
        url: `/pages/activityDetail/index?id=${this.activityId}`
      })
    }
  },

  onCreateAnother() {
    wx.navigateTo({
      url: '/pages/activityCreate/index'
    })
  },

  onBackHome() {
    wx.reLaunch({
      url: '/pages/index/index'
    })
  }
})