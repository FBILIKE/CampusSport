// pages/register/register.js
const app = getApp()
const request = require('../../utils/request.js')

Page({
  data: {
    step: 1,
    form: {
      username: '',
      password: '',
      confirmPassword: '',
      nickname: '',
      avatar: '',
      skilled_sport: '',
      level: 'beginner',
      department: ''
    },
    sportTypes: ['篮球', '足球', '羽毛球', '乒乓球', '网球', '跑步', '游泳', '健身','骑行'],
    sportTypeIndex: 0,
    currentSportType: '请选择擅长运动',
    levels: [
      { value: 'beginner', label: '初级' },
      { value: 'intermediate', label: '中级' },
      { value: 'advanced', label: '高级' }
    ],
    levelIndex: 0,
    currentLevel: '请选择水平等级'
  },

  onLoad(options) {
    if (options.username) {
      this.setData({
        'form.username': options.username
      })
    }
  },

  onUsernameInput(e) {
    this.setData({
      'form.username': e.detail.value
    })
  },

  onPasswordInput(e) {
    this.setData({
      'form.password': e.detail.value
    })
  },

  onConfirmPasswordInput(e) {
    this.setData({
      'form.confirmPassword': e.detail.value
    })
  },

  onDepartmentInput(e) {
    this.setData({
      'form.department': e.detail.value
    })
  },

  onNextStep() {
    const { username, password, confirmPassword } = this.data.form
    
    if (!username) {
      wx.showToast({ title: '请输入学号/工号', icon: 'none' })
      return
    }
    
    if (!password) {
      wx.showToast({ title: '请输入密码', icon: 'none' })
      return
    }
    
    if (password !== confirmPassword) {
      wx.showToast({ title: '两次密码不一致', icon: 'none' })
      return
    }

    if (!this.validateStudentId(username)) {
      wx.showToast({ title: '请输入正确的学号/工号格式', icon: 'none' })
      return
    }

    this.setData({ step: 2 })
  },

  validateStudentId(id) {
    return /^\d{8,12}$/.test(id)
  },

  onNicknameInput(e) {
    this.setData({
      'form.nickname': e.detail.value
    })
  },

  onSportTypeChange(e) {
    const index = parseInt(e.detail.value)
    const sportType = this.data.sportTypes[index]
    this.setData({
      'form.skilled_sport': sportType,
      sportTypeIndex: index,
      currentSportType: sportType
    })
  },

  onLevelChange(e) {
    const index = parseInt(e.detail.value)
    const level = this.data.levels[index]
    this.setData({
      'form.level': level.value,
      levelIndex: index,
      currentLevel: level.label
    })
  },

  onChooseAvatar() {
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sourceType: ['album', 'camera'],
      success: (res) => {
        const tempFilePath = res.tempFiles[0].tempFilePath
        this.setData({
          'form.avatar': tempFilePath
        })
      }
    })
  },

  onCompleteRegistration() {
    const { nickname, skilled_sport } = this.data.form
    
    if (!nickname) {
      wx.showToast({ title: '请输入昵称', icon: 'none' })
      return
    }

    wx.showLoading({ title: '注册中...' })

    // 先注册账号
    request({
      url: '/register',
      method: 'POST',
      data: {
        username: this.data.form.username,
        password: this.data.form.password,
        department: this.data.form.department
      }
    }).then(res => {
      if (res.code === 200) {
        // 注册成功后自动登录
        return request({
          url: '/login',
          method: 'POST',
          data: {
            username: this.data.form.username,
            password: this.data.form.password
          }
        })
      } else {
        throw new Error(res.message || '注册失败')
      }
    }).then(res => {
      if (res.code === 200) {
        // 登录成功后更新个人资料
        const userInfo = res.data
        app.globalData.userInfo = userInfo
        wx.setStorageSync('userInfo', userInfo)
        
        return request({
          url: '/user/profile',
          method: 'PUT',
          data: {
            user_id: userInfo.id,
            nickname: nickname,
            skilled_sport: skilled_sport,
            level: this.data.form.level,
            avatar: this.data.form.avatar
          }
        })
      } else {
        throw new Error(res.message || '登录失败')
      }
    }).then(res => {
      if (res.code === 200) {
        wx.showToast({ title: '注册成功', icon: 'success' })
        
        // 更新用户信息
        app.globalData.userInfo = res.data
        wx.setStorageSync('userInfo', res.data)
        
        // 跳转到首页
        setTimeout(() => {
          wx.reLaunch({
            url: '/pages/index/index'
          })
        }, 1500)
      }
    }).catch(err => {
      wx.hideLoading()
      wx.showToast({ title: err.message || '注册失败', icon: 'none' })
    })
  },

  onBack() {
    if (this.data.step === 2) {
      this.setData({ step: 1 })
    } else {
      wx.navigateBack()
    }
  }
})