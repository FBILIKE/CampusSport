// pages/activityCreate/index.js
const app = getApp()
const request = require('../../utils/request.js')

Page({
  data: {
    mode: 'create',
    myActivities: [],
    formData: {
      sport_type: '跑步',
      title: '',
      activity_time: '',
      location: '',
      max_participants: 10,
      description: ''
    },
    sportTypes: ['跑步', '篮球', '足球', '羽毛球', '乒乓球', '游泳', '健身', '瑜伽', '骑行', '网球', '其他'],
    
    // 日历相关数据
    showCalendar: false,
    calendarData: {
      year: new Date().getFullYear(),
      month: new Date().getMonth() + 1,
      days: [],
      selectedDate: ''
    },
    selectedHour: '12',
    selectedMinute: '00',
    showTimePicker: false,
    minutes: [] // 存储分钟数组
  },

  onLoad(options) {
    console.log('页面参数:', options)
    
    if (options.type === 'my') {
      this.setData({ mode: 'my' })
      console.log('进入我的活动模式')
      this.loadMyActivities()
      wx.setNavigationBarTitle({
        title: '我的活动'
      })
    } else {
      this.setData({ mode: 'create' })
      console.log('进入创建活动模式')
      wx.setNavigationBarTitle({
        title: '创建活动'
      })
      this.initCalendar()
    }
  },

  onShow() {
    if (this.data.mode === 'my') {
      this.loadMyActivities()
    }
  },

  // 初始化日历数据
  initCalendar() {
    const now = new Date()
    const year = now.getFullYear()
    const month = now.getMonth() + 1
    
    // 生成00-59的分钟数组
    const minutes = []
    for (let i = 0; i < 60; i++) {
      minutes.push(i.toString().padStart(2, '0'))
    }
    
    this.setData({
      'calendarData.year': year,
      'calendarData.month': month,
      selectedHour: now.getHours().toString().padStart(2, '0'),
      selectedMinute: '00',
      minutes: minutes
    })
    
    this.generateCalendarData(year, month)
  },

  // 生成日历数据
  generateCalendarData(year, month) {
    const days = []
    
    // 获取当月第一天
    const firstDay = new Date(year, month - 1, 1)
    // 获取当月最后一天
    const lastDay = new Date(year, month, 0)
    // 获取当月第一天是星期几 (0是周日)
    const firstDayWeek = firstDay.getDay()
    // 获取上个月最后一天
    const prevMonthLastDay = new Date(year, month - 1, 0).getDate()
    
    // 添加上个月的日期
    for (let i = firstDayWeek - 1; i >= 0; i--) {
      days.push({
        day: prevMonthLastDay - i,
        isCurrentMonth: false,
        isToday: false,
        fullDate: `${year}-${(month - 1).toString().padStart(2, '0')}-${(prevMonthLastDay - i).toString().padStart(2, '0')}`
      })
    }
    
    // 添加当前月的日期
    const today = new Date()
    const todayStr = `${today.getFullYear()}-${(today.getMonth() + 1).toString().padStart(2, '0')}-${today.getDate().toString().padStart(2, '0')}`
    
    for (let i = 1; i <= lastDay.getDate(); i++) {
      const fullDate = `${year}-${month.toString().padStart(2, '0')}-${i.toString().padStart(2, '0')}`
      days.push({
        day: i,
        isCurrentMonth: true,
        isToday: fullDate === todayStr,
        fullDate: fullDate
      })
    }
    
    // 添加下个月的日期
    const totalCells = 42 // 6行7列
    const nextMonthDays = totalCells - days.length
    for (let i = 1; i <= nextMonthDays; i++) {
      days.push({
        day: i,
        isCurrentMonth: false,
        isToday: false,
        fullDate: `${year}-${(month + 1).toString().padStart(2, '0')}-${i.toString().padStart(2, '0')}`
      })
    }
    
    this.setData({
      'calendarData.days': days
    })
  },

  // 显示日历
  showCalendarPicker() {
    this.setData({
      showCalendar: true
    })
  },

  // 隐藏日历
  hideCalendar() {
    this.setData({
      showCalendar: false,
      showTimePicker: false
    })
  },

  // 选择日期
  selectDate(e) {
    const { date } = e.currentTarget.dataset
    if (!date.isCurrentMonth) return
    
    this.setData({
      'calendarData.selectedDate': date.fullDate,
      showTimePicker: true
    })
  },

  // 选择小时
  onHourChange(e) {
    const value = e.detail.value
    this.setData({
      selectedHour: value.toString().padStart(2, '0')
    })
  },

  // 选择分钟
  onMinuteChange(e) {
    const value = e.detail.value
    this.setData({
      selectedMinute: this.data.minutes[value]
    })
  },

  // 确认选择时间
  confirmDateTime() {
    const { selectedDate } = this.data.calendarData
    const { selectedHour, selectedMinute } = this.data
    
    if (!selectedDate) {
      wx.showToast({
        title: '请选择日期',
        icon: 'none'
      })
      return
    }
    
    // 格式化时间为 YYYY-MM-DD HH:mm:ss (与数据库格式一致)
    const formattedTime = `${selectedDate} ${selectedHour}:${selectedMinute}:00`
    
    this.setData({
      'formData.activity_time': formattedTime,
      showCalendar: false,
      showTimePicker: false
    })
    
    console.log('选择的时间:', formattedTime)
  },

  // 上个月
  prevMonth() {
    let { year, month } = this.data.calendarData
    
    if (month === 1) {
      month = 12
      year--
    } else {
      month--
    }
    
    this.setData({
      'calendarData.year': year,
      'calendarData.month': month,
      'calendarData.selectedDate': ''
    })
    
    this.generateCalendarData(year, month)
  },

  // 下个月
  nextMonth() {
    let { year, month } = this.data.calendarData
    
    if (month === 12) {
      month = 1
      year++
    } else {
      month++
    }
    
    this.setData({
      'calendarData.year': year,
      'calendarData.month': month,
      'calendarData.selectedDate': ''
    })
    
    this.generateCalendarData(year, month)
  },

  // 在 Page 对象中添加下拉刷新方法
  onPullDownRefresh() {
    if (this.data.mode === 'my') {
      this.loadMyActivities().then(() => {
        wx.stopPullDownRefresh()
      }).catch(() => {
        wx.stopPullDownRefresh()
      })
    } else {
      wx.stopPullDownRefresh()
    }
  },

  // 修改 loadMyActivities 方法，返回 Promise
  loadMyActivities() {
    return new Promise((resolve, reject) => {
      if (!app.globalData.userInfo || !app.globalData.userInfo.id) {
        console.log('用户未登录或用户ID不存在')
        wx.redirectTo({ url: '/pages/login/index' })
        reject(new Error('用户未登录'))
        return
      }

      const userId = app.globalData.userInfo.id
      console.log('加载用户ID为:', userId, '的活动')

      wx.showLoading({
        title: '加载中...'
      })

      request({
        url: `/activities?creator_id=${userId}`,  // request.js 会自动加上 /api
        method: 'GET'
      }).then(res => {
        wx.hideLoading()
        console.log('我的活动API完整响应:', res)
        
        if (res.code === 200) {
          const activitiesData = Array.isArray(res.data) ? res.data : []
          console.log('活动数据数组:', activitiesData)
          
          const myActivities = activitiesData.map(activity => {
            return {
              id: activity.id,
              title: activity.title || '未命名活动',
              sport_type: activity.sport_type || '未知运动',
              activity_time: this.formatActivityTime(activity.activity_time),
              location: activity.location || '地点待定',
              max_participants: activity.max_participants || 0,
              current_participants: activity.current_participants || 0,
              status: activity.status || 'pending',
              status_text: this.getStatusText(activity.status),
              status_class: this.getStatusClass(activity.status),
              description: activity.description || '',
              creator_id: activity.creator_id,
              created_at: activity.created_at
            }
          })

          console.log('处理后的我的活动:', myActivities)
          this.setData({ myActivities })
          resolve(myActivities)
          
        } else {
          console.error('API返回错误:', res)
          this.setData({ myActivities: [] })
          wx.showToast({
            title: '加载失败: ' + (res.message || '未知错误'),
            icon: 'none'
          })
          reject(new Error(res.message || '加载失败'))
        }
      }).catch(err => {
        wx.hideLoading()
        console.error('加载活动失败:', err)
        this.setData({ myActivities: [] })
        wx.showToast({
          title: '加载失败，请检查网络',
          icon: 'none'
        })
        reject(err)
      })
    })
  },

  // 时间格式化方法
  formatActivityTime(timeString) {
    if (!timeString) return '时间待定'
    
    try {
      // 处理后端返回的时间格式
      const date = new Date(timeString.replace(' ', 'T'))
      return date.toLocaleString('zh-CN', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit'
      }).replace(/\//g, '-')
    } catch (e) {
      console.error('时间格式化错误:', e)
      return timeString
    }
  },

  // 获取状态文本
  getStatusText(status) {
    const statusMap = {
      'pending': '审核中',
      'approved': '已通过',
      'rejected': '已拒绝',
      'ended': '已结束'
    }
    return statusMap[status] || '未知状态'
  },

  // 获取状态样式类
  getStatusClass(status) {
    const statusClassMap = {
      'pending': 'pending',
      'approved': 'approved',
      'rejected': 'rejected',
      'ended': 'ended'
    }
    return statusClassMap[status] || 'pending'
  },

  // ========== 创建活动相关方法 ==========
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

  // 选择人数
  onNumberChange(e) {
    const value = parseInt(e.detail.value) + 1
    this.setData({
      'formData.max_participants': value * 10
    })
  },

  // 提交创建活动
  onCreateSubmit() {
    const { formData } = this.data
    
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
      title: '创建中...'
    })
  
    const submitData = {
      sport_type: formData.sport_type,
      title: formData.title,
      activity_time: formData.activity_time,
      location: formData.location,
      max_participants: formData.max_participants,
      description: formData.description || '',
      creator_id: app.globalData.userInfo.id
    }
  
    console.log('提交的活动数据:', submitData)
  
    request({
      url: '/activity',  // request.js 会自动加上 /api
      method: 'POST',
      data: submitData
    }).then(res => {
      wx.hideLoading()
      console.log('创建活动完整响应:', res)
      
      if (res.code === 200) {
        wx.showToast({
          title: '创建成功，等待审核',
          icon: 'success',
          duration: 2000
        })
        
        // 重置表单
        this.setData({
          formData: {
            sport_type: '跑步',
            title: '',
            activity_time: '',
            location: '',
            max_participants: 10,
            description: ''
          }
        })
        
        // 重要：创建成功后立即切换到"我的活动"页面并刷新
        setTimeout(() => {
          this.setData({ mode: 'my' })
          wx.setNavigationBarTitle({
            title: '我的活动'
          })
          this.loadMyActivities() // 立即刷新活动列表
        }, 1500)
        
      } else {
        wx.showToast({
          title: res.message || '创建失败',
          icon: 'none'
        })
      }
    }).catch(err => {
      wx.hideLoading()
      console.error('创建活动失败:', err)
      wx.showToast({
        title: '创建失败，请检查网络连接',
        icon: 'none'
      })
    })
  },

  // ========== 查看活动相关方法 ==========
  onViewActivityDetail(e) {
    const activityId = e.currentTarget.dataset.id
    if (activityId) {
      wx.navigateTo({
        url: `/pages/activityDetail/index?id=${activityId}`
      })
    }
  },
  
  onEditActivity(e) {
    const activityId = e.currentTarget.dataset.id
    if (activityId) {
      wx.navigateTo({
        url: `/pages/activityEdit/index?id=${activityId}`
      })
    }
  },

  onDeleteActivity(e) {
    const activityId = e.currentTarget.dataset.id
    const activityTitle = e.currentTarget.dataset.title
    
    wx.showModal({
      title: '确认删除',
      content: `确定要删除活动"${activityTitle}"吗？此操作不可撤销。`,
      success: (res) => {
        if (res.confirm) {
          this.deleteActivity(activityId)
        }
      }
    })
  },

  deleteActivity(activityId) {
    wx.showLoading({
      title: '删除中...'
    })

    request({
      url: `/activities/${activityId}`,  // request.js 会自动加上 /api
      method: 'DELETE'
    }).then(res => {
      wx.hideLoading()
      if (res.code === 200) {
        wx.showToast({
          title: '删除成功',
          icon: 'success'
        })
        this.loadMyActivities()
      } else {
        wx.showToast({
          title: res.message || '删除失败',
          icon: 'none'
        })
      }
    }).catch(err => {
      wx.hideLoading()
      console.error('删除活动失败:', err)
      wx.showToast({
        title: '删除失败',
        icon: 'none'
      })
    })
  },

  onSwitchToCreate() {
    this.setData({ mode: 'create' })
    wx.setNavigationBarTitle({
      title: '创建活动'
    })
    this.initCalendar()
  },

  onRefresh() {
    if (this.data.mode === 'my') {
      this.loadMyActivities()
    }
  },

  // 备用加载方法 - 如果上面的方法不工作，使用这个
  loadMyActivitiesBackup() {
    if (!app.globalData.userInfo || !app.globalData.userInfo.id) {
      console.log('用户未登录或用户ID不存在')
      return
    }

    const userId = app.globalData.userInfo.id
    console.log('使用备用方法加载用户活动，用户ID:', userId)

    wx.showLoading({
      title: '加载中...'
    })

    // 方法1：先尝试获取所有活动，然后在前端过滤
    request({
      url: '/activities',  // request.js 会自动加上 /api
      method: 'GET'
    }).then(res => {
      wx.hideLoading()
      console.log('所有活动API响应:', res)
      
      if (res.code === 200 && Array.isArray(res.data)) {
        // 在前端过滤出当前用户创建的活动
        const myActivities = res.data.filter(activity => {
          return activity.creator_id == userId
        }).map(activity => {
          return {
            id: activity.id,
            title: activity.title || '未命名活动',
            sport_type: activity.sport_type || '未知运动',
            activity_time: this.formatActivityTime(activity.activity_time),
            location: activity.location || '地点待定',
            max_participants: activity.max_participants || 0,
            current_participants: activity.current_participants || 0,
            status: activity.status || 'pending',
            status_text: this.getStatusText(activity.status),
            status_class: this.getStatusClass(activity.status),
            description: activity.description || '',
            creator_id: activity.creator_id,
            created_at: activity.created_at
          }
        })

        console.log('过滤后的我的活动:', myActivities)
        this.setData({ myActivities })
        
        if (myActivities.length === 0) {
          wx.showToast({
            title: '您还没有创建过活动',
            icon: 'none'
          })
        }
      } else {
        this.setData({ myActivities: [] })
        wx.showToast({
          title: '加载失败',
          icon: 'none'
        })
      }
    }).catch(err => {
      wx.hideLoading()
      console.error('备用加载方法失败:', err)
      this.setData({ myActivities: [] })
    })
  }
})