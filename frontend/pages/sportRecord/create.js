// pages/sportRecord/create/create.js
const app = getApp()

Page({
  data: {
    form: {
      user_id: null,
      sport_type: '',
      duration: 30,
      record_date: '',
      notes: ''
    },
    sportTypes: ['跑步', '游泳', '篮球', '足球', '羽毛球', '乒乓球', '健身', '瑜伽', '骑行'],
    sportTypeIndex: 0,
    isEdit: false,
    recordId: null,
    loading: false,
    minDate: '2020-01-01',
    maxDate: ''
  },

  onLoad(options) {
    if (!app.globalData.userInfo) {
      wx.redirectTo({ url: '/pages/login/index' })
      return
    }

    // 设置最大日期为今天
    const today = this.getTodayDate()
    this.setData({
      'form.user_id': app.globalData.userInfo.id,
      'form.record_date': today,
      maxDate: today
    })

    // 检查是否是编辑模式
    if (options.id) {
      this.setData({
        isEdit: true,
        recordId: options.id
      })
      this.loadRecordDetail()
    }
  },

  // 获取今天日期
  getTodayDate() {
    const now = new Date()
    const year = now.getFullYear()
    const month = (now.getMonth() + 1).toString().padStart(2, '0')
    const day = now.getDate().toString().padStart(2, '0')
    return `${year}-${month}-${day}`
  },

  // 加载记录详情（编辑模式）
  loadRecordDetail() {
    wx.showLoading({ title: '加载中' })

    wx.request({
      url: `http://127.0.0.1:5000/api/sport-records/${this.data.recordId}`,
      method: 'GET',
      success: (res) => {
        wx.hideLoading()
        if (res.data.code === 200) {
          const record = res.data.data
          const sportTypeIndex = this.data.sportTypes.indexOf(record.sport_type)
          
          this.setData({
            form: {
              user_id: record.user_id,
              sport_type: record.sport_type,
              duration: record.duration,
              record_date: record.record_date,
              notes: record.notes || ''
            },
            sportTypeIndex: sportTypeIndex >= 0 ? sportTypeIndex : 0
          })
        } else {
          wx.showToast({ title: '加载失败', icon: 'none' })
        }
      },
      fail: () => {
        wx.hideLoading()
        wx.showToast({ title: '网络错误', icon: 'none' })
      }
    })
  },

  // 运动类型改变
  onSportTypeChange(e) {
    const index = parseInt(e.detail.value)
    this.setData({
      sportTypeIndex: index,
      'form.sport_type': this.data.sportTypes[index]
    })
  },

  // 时长改变
  onDurationChange(e) {
    this.setData({
      'form.duration': e.detail.value
    })
  },

  // 日期改变
  onDateChange(e) {
    this.setData({
      'form.record_date': e.detail.value
    })
  },

  // 备注输入
  onNotesInput(e) {
    this.setData({
      'form.notes': e.detail.value
    })
  },

  // 提交表单
  onSubmit() {
    if (this.data.loading) return

    const form = this.data.form
    if (!form.sport_type) {
      wx.showToast({ title: '请选择运动类型', icon: 'none' })
      return
    }

    this.setData({ loading: true })

    const url = this.data.isEdit 
      ? `http://127.0.0.1:5000/api/sport-records/${this.data.recordId}`
      : 'http://127.0.0.1:5000/api/sport-records'
    
    const method = this.data.isEdit ? 'PUT' : 'POST'

    wx.request({
      url: url,
      method: method,
      data: form,
      success: (res) => {
        this.setData({ loading: false })
        if (res.data.code === 200) {
          wx.showToast({
            title: this.data.isEdit ? '更新成功' : '添加成功',
            icon: 'success',
            success: () => {
              setTimeout(() => {
                wx.navigateBack()
              }, 1500)
            }
          })
        } else {
          wx.showToast({ title: res.data.message || '操作失败', icon: 'none' })
        }
      },
      fail: () => {
        this.setData({ loading: false })
        wx.showToast({ title: '网络错误', icon: 'none' })
      }
    })
  }
})