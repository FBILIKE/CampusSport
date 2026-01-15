// pages/sportRecord/detail/detail.js
Page({
  data: {
    recordId: null,
    record: {},
    loading: true,
    error: null
  },

  onLoad(options) {
    console.log('详情页面参数:', options)
    
    if (options && options.id) {
      this.setData({ 
        recordId: options.id,
        loading: true 
      })
      this.loadRecordDetail()
    } else {
      console.error('缺少记录ID参数')
      this.setData({ 
        loading: false,
        error: '记录ID不存在，请返回重试'
      })
      wx.showToast({
        title: '参数错误',
        icon: 'none'
      })
    }
  },

  onShow() {
    // 页面显示时刷新数据
    if (this.data.recordId) {
      this.loadRecordDetail()
    }
  },

  // 加载记录详情
  loadRecordDetail() {
    if (!this.data.recordId) {
      console.error('recordId 为空')
      this.setData({
        error: '记录ID为空',
        loading: false
      })
      return
    }
    
    this.setData({ loading: true, error: null })
    
    console.log('正在加载记录详情，ID:', this.data.recordId)
    
    wx.showLoading({ title: '加载中...' })
    
    wx.request({
      url: `http://127.0.0.1:5000/api/sport-records/${this.data.recordId}`,
      method: 'GET',
      success: (res) => {
        wx.hideLoading()
        console.log('记录详情响应:', res)
        if (res.data.code === 200) {
          const record = res.data.data
          // 前端计算热量消耗
          record.calories = this.calculateCalories(record.sport_type, record.duration)
          
          this.setData({
            record: record,
            loading: false
          })
        } else {
          this.setData({
            error: res.data.message || '加载失败',
            loading: false
          })
          wx.showToast({
            title: res.data.message || '加载失败',
            icon: 'none'
          })
        }
      },
      fail: (err) => {
        wx.hideLoading()
        console.error('网络错误:', err)
        this.setData({
          error: '网络错误，请检查网络连接',
          loading: false
        })
        wx.showToast({
          title: '网络错误',
          icon: 'none'
        })
      }
    })
  },

  // 计算热量消耗
  calculateCalories(sportType, duration) {
    const metValues = {
      '跑步': 8.0, '游泳': 6.0, '篮球': 6.5, '足球': 7.0,
      '羽毛球': 5.5, '乒乓球': 4.0, '网球': 7.3, '健身': 5.0,
      '瑜伽': 3.0, '骑行': 7.5, '登山': 6.0, '舞蹈': 5.0
    }
    
    const met = metValues[sportType] || 5.0
    const calories = met * 65 * (duration / 60)
    return Math.round(calories)
  },

  // 计算平均热量消耗率
  calculateAvgCalories() {
    const { record } = this.data
    if (!record.calories || !record.duration) return 0
    
    const caloriesPerMinute = record.calories / record.duration
    return Math.round(caloriesPerMinute * 60)
  },

  // 获取运动图标
  getSportIcon(sportType) {
    const icons = {
      '跑步': '🏃', '游泳': '🏊', '篮球': '🏀', '足球': '⚽',
      '羽毛球': '🏸', '乒乓球': '🏓', '网球': '🎾', '健身': '💪',
      '瑜伽': '🧘', '骑行': '🚴', '登山': '⛰️', '舞蹈': '💃'
    }
    return icons[sportType] || '🏃'
  },

  // 格式化完整日期
  formatFullDate(dateString) {
    if (!dateString) return ''
    try {
      const date = new Date(dateString)
      const now = new Date()
      
      const isToday = date.toDateString() === now.toDateString()
      const isYesterday = new Date(now - 86400000).toDateString() === date.toDateString()
      
      if (isToday) return '今天'
      if (isYesterday) return '昨天'
      
      const weekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']
      const weekday = weekdays[date.getDay()]
      
      return `${date.getMonth() + 1}月${date.getDate()}日 ${weekday}`
    } catch (e) {
      return dateString
    }
  },

  // 格式化时间
  formatTime(dateString) {
    if (!dateString) return ''
    try {
      const date = new Date(dateString)
      const hours = date.getHours().toString().padStart(2, '0')
      const minutes = date.getMinutes().toString().padStart(2, '0')
      return `${hours}:${minutes}`
    } catch (e) {
      return ''
    }
  },

  // 查看关联活动
  onViewRelatedActivity() {
    const { record } = this.data
    if (record.activity_id) {
      wx.navigateTo({
        url: `/pages/activityDetail/index?id=${record.activity_id}`
      })
    }
  },

  // 编辑记录
  onEditRecord() {
    const { record } = this.data
    wx.navigateTo({
      url: `/pages/sportRecord/create?edit=1&id=${record.id}`
    })
  },

  // 删除记录
  onDeleteRecord() {
    wx.showModal({
      title: '确认删除',
      content: '确定要删除这条运动记录吗？此操作不可撤销。',
      confirmColor: '#FF3B30',
      success: (res) => {
        if (res.confirm) {
          this.deleteRecord()
        }
      }
    })
  },

  // 执行删除
  deleteRecord() {
    wx.showLoading({ title: '删除中...' })
    
    wx.request({
      url: `http://127.0.0.1:5000/api/sport-records/${this.data.recordId}`,
      method: 'DELETE',
      success: (res) => {
        wx.hideLoading()
        if (res.data.code === 200) {
          wx.showToast({
            title: '删除成功',
            icon: 'success',
            success: () => {
              setTimeout(() => {
                // 返回上一页并刷新
                const pages = getCurrentPages()
                if (pages.length > 1) {
                  const prevPage = pages[pages.length - 2]
                  if (prevPage && prevPage.onShow) {
                    prevPage.onShow()
                  }
                }
                wx.navigateBack()
              }, 1500)
            }
          })
        } else {
          wx.showToast({
            title: res.data.message || '删除失败',
            icon: 'none'
          })
        }
      },
      fail: (err) => {
        wx.hideLoading()
        wx.showToast({
          title: '网络错误',
          icon: 'none'
        })
      }
    })
  }
})