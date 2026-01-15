// pages/activityEdit/index.js
const app = getApp()
const request = require('../../utils/request.js')

Page({
  data: {
    activityId: null,
    formData: {
      sport_type: '跑步',
      title: '',
      activity_time: '',
      location: '',
      max_participants: 10,
      description: ''
    },
    sportTypes: ['跑步', '篮球', '足球', '羽毛球', '乒乓球', '游泳', '健身', '瑜伽', '骑行', '网球', '其他']
  },

  onLoad(options) {
    if (options.id) {
      this.setData({ activityId: options.id })
      this.loadActivityDetail(options.id)
    } else {
      wx.showToast({
        title: '活动ID不存在',
        icon: 'none'
      })
      setTimeout(() => {
        wx.navigateBack()
      }, 1500)
    }
  },

  // 加载活动详情
  loadActivityDetail(activityId) {
    wx.showLoading({
      title: '加载中...'
    })

    request({
      url: `/activities/${activityId}`,
      method: 'GET'
    }).then(res => {
      wx.hideLoading()
      if (res.code === 200 && res.data) {
        const activity = res.data
        this.setData({
          formData: {
            sport_type: activity.sport_type || '跑步',
            title: activity.title || '',
            activity_time: activity.activity_time || '',
            location: activity.location || '',
            max_participants: activity.max_participants || 10,
            description: activity.description || ''
          }
        })
      } else {
        wx.showToast({
          title: '加载活动失败',
          icon: 'none'
        })
      }
    }).catch(err => {
      wx.hideLoading()
      console.error('加载活动详情失败:', err)
      wx.showToast({
        title: '加载失败',
        icon: 'none'
      })
    })
  },

  // 表单输入处理
  onFormInput(e) {
    const { field } = e.currentTarget.dataset
    const { value } = e.detail
    this.setData({
      [`formData.${field}`]: value
    })
  },

  // 选择运动类型
  onSportTypeChange(e) {
    const value = e.detail.value
    this.setData({
      'formData.sport_type': this.data.sportTypes[value]
    })
  },

  // 选择时间
  onTimeChange(e) {
    this.setData({
      'formData.activity_time': e.detail.value
    })
  },

  // 选择人数
  onNumberChange(e) {
    const value = parseInt(e.detail.value) + 1
    this.setData({
      'formData.max_participants': value * 10
    })
  },

  // 提交修改
  onSubmit() {
    const { formData, activityId } = this.data
    
    // 表单验证
    if (!formData.title.trim()) {
      wx.showToast({
        title: '请输入活动标题',
        icon: 'none'
      })
      return
    }

    if (!formData.activity_time) {
      wx.showToast({
        title: '请选择活动时间',
        icon: 'none'
      })
      return
    }

    if (!formData.location.trim()) {
      wx.showToast({
        title: '请输入活动地点',
        icon: 'none'
      })
      return
    }

    wx.showLoading({
      title: '保存中...'
    })

    // 提交修改数据
    const submitData = {
      sport_type: formData.sport_type,
      title: formData.title,
      activity_time: formData.activity_time,
      location: formData.location,
      max_participants: formData.max_participants,
      description: formData.description || '',
      status: 'pending' // 修改后重新进入审核状态
    }

    request({
      url: `/activities/${activityId}`,
      method: 'PUT',
      data: submitData
    }).then(res => {
      wx.hideLoading()
      if (res.code === 200) {
        wx.showToast({
          title: '修改成功，等待重新审核',
          icon: 'success',
          duration: 2000
        })
        // 返回上一页
        setTimeout(() => {
          wx.navigateBack()
        }, 2000)
      } else {
        wx.showToast({
          title: res.message || '修改失败',
          icon: 'none'
        })
      }
    }).catch(err => {
      wx.hideLoading()
      console.error('修改活动失败:', err)
      wx.showToast({
        title: '修改失败',
        icon: 'none'
      })
    })
  },

  // 取消编辑
  onCancel() {
    wx.navigateBack()
  }
})