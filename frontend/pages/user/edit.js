// pages/user/edit.js
const app = getApp()
const request = require('../../utils/request.js')

Page({
  data: {
    userInfo: null,
    form: {
      nickname: '',
      avatar: '',
      skilled_sport: '',
      level: 'beginner',
      department: ''
    },
    sportTypes: ['篮球', '足球', '羽毛球', '乒乓球', '网球', '跑步', '游泳', '健身', '瑜伽', '舞蹈', '武术', '其他'],
    sportTypeIndex: 0,
    currentSportType: '请选择擅长运动',
    levels: [
      { value: 'beginner', label: '初级' },
      { value: 'intermediate', label: '中级' },
      { value: 'advanced', label: '高级' }
    ],
    levelIndex: 0,
    currentLevel: '请选择水平等级',
    fromLogin: false,
    isLoading: false,
    // 新增密码修改相关数据
    showPasswordModal: false,
    passwordForm: {
      oldPassword: '',
      newPassword: '',
      confirmPassword: ''
    },
    isChangingPassword: false
  },

  onLoad(options) {
    console.log('编辑页面加载，baseURL:', app.globalData.baseURL)
    this.setData({ fromLogin: options.from === 'login' })
    
    const userInfo = app.globalData.userInfo
    if (userInfo) {
      this.initFormData(userInfo)
    } else {
      wx.showToast({
        title: '用户信息获取失败',
        icon: 'none',
        success: () => {
          setTimeout(() => {
            wx.navigateBack()
          }, 1500)
        }
      })
    }
  },

  // 初始化表单数据
  initFormData(userInfo) {
    console.log('初始化用户数据:', userInfo)
    
    // 处理头像路径
    let avatarUrl = userInfo.avatar || ''
    if (avatarUrl && (avatarUrl.startsWith('tmp/') || avatarUrl.startsWith('http://tmp/'))) {
      avatarUrl = '/images/default-avatar.png'
    } else if (avatarUrl && avatarUrl.startsWith('/avatars/') && app.globalData.baseURL) {
      avatarUrl = app.globalData.baseURL + avatarUrl
    } else if (!avatarUrl || !avatarUrl.startsWith('http')) {
      avatarUrl = '/images/default-avatar.png'
    }
    
    const formData = {
      nickname: userInfo.nickname || '',
      avatar: avatarUrl,
      skilled_sport: userInfo.skilled_sport || '',
      level: userInfo.level || 'beginner',
      department: userInfo.department || ''
    }
    
    // 更新选择器显示
    const sportIndex = this.data.sportTypes.indexOf(formData.skilled_sport)
    
    let levelIndex = 0
    if (formData.level) {
      const foundIndex = this.data.levels.findIndex(item => item.value === formData.level)
      levelIndex = foundIndex >= 0 ? foundIndex : 0
    }
    
    const currentLevel = this.getLevelLabel(formData.level)
    
    console.log('初始化后的数据:', {
      formLevel: formData.level,
      levelIndex: levelIndex,
      currentLevel: currentLevel,
      avatar: formData.avatar
    })
    
    this.setData({
      userInfo: userInfo,
      form: formData,
      sportTypeIndex: sportIndex >= 0 ? sportIndex : 0,
      currentSportType: formData.skilled_sport || '请选择擅长运动',
      levelIndex: levelIndex,
      currentLevel: currentLevel
    })
  },

  // ==================== 密码修改功能 ====================

  // 显示修改密码模态框
  showChangePassword() {
    this.setData({
      showPasswordModal: true,
      passwordForm: {
        oldPassword: '',
        newPassword: '',
        confirmPassword: ''
      }
    })
  },

  // 隐藏修改密码模态框
  hideChangePassword() {
    this.setData({
      showPasswordModal: false
    })
  },

  // 阻止事件冒泡
  stopPropagation() {
    return
  },

  // 密码输入处理
  onOldPasswordInput(e) {
    this.setData({
      'passwordForm.oldPassword': e.detail.value
    })
  },

  onNewPasswordInput(e) {
    this.setData({
      'passwordForm.newPassword': e.detail.value
    })
  },

  onConfirmPasswordInput(e) {
    this.setData({
      'passwordForm.confirmPassword': e.detail.value
    })
  },

  // 验证密码格式
  validatePassword(password) {
    if (password.length < 6 || password.length > 20) {
      return '密码长度应为6-20位'
    }
    return null
  },

  // 提交密码修改
  onChangePasswordSubmit() {
    const { oldPassword, newPassword, confirmPassword } = this.data.passwordForm
    
    // 验证输入
    if (!oldPassword) {
      wx.showToast({ title: '请输入当前密码', icon: 'none' })
      return
    }

    if (!newPassword) {
      wx.showToast({ title: '请输入新密码', icon: 'none' })
      return
    }

    if (!confirmPassword) {
      wx.showToast({ title: '请确认新密码', icon: 'none' })
      return
    }

    if (newPassword !== confirmPassword) {
      wx.showToast({ title: '两次输入的新密码不一致', icon: 'none' })
      return
    }

    const passwordError = this.validatePassword(newPassword)
    if (passwordError) {
      wx.showToast({ title: passwordError, icon: 'none' })
      return
    }

    this.setData({ isChangingPassword: true })

    // 调用密码修改API
    this.changePassword(oldPassword, newPassword)
  },

  // 调用后端API修改密码
  changePassword(oldPassword, newPassword) {
    const userId = this.data.userInfo.id
    
    request({
      url: '/api/user/change-password',
      method: 'POST',
      data: {
        user_id: userId,
        old_password: oldPassword,
        new_password: newPassword
      }
    }).then(res => {
      this.setData({ isChangingPassword: false })
      
      if (res.code === 200) {
        wx.showToast({
          title: '密码修改成功',
          icon: 'success'
        })
        
        // 关闭模态框
        this.hideChangePassword()
        
        // 清空表单
        this.setData({
          passwordForm: {
            oldPassword: '',
            newPassword: '',
            confirmPassword: ''
          }
        })
        
      } else {
        wx.showToast({
          title: res.message || '密码修改失败',
          icon: 'none'
        })
      }
    }).catch(err => {
      this.setData({ isChangingPassword: false })
      console.error('密码修改失败:', err)
      wx.showToast({
        title: '网络错误，请重试',
        icon: 'none'
      })
    })
  },

  // ==================== 原有功能保持不变 ====================

  // 选择头像
  onChooseAvatar(e) {
    console.log('选择头像事件:', e)
    console.log('当前baseURL:', app.globalData.baseURL)
    
    if (!app.globalData.baseURL) {
      console.error('baseURL未配置')
      wx.showModal({
        title: '配置错误',
        content: '服务器地址未配置，请检查app.js中的baseURL设置',
        showCancel: false
      })
      return
    }
    
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sourceType: ['album', 'camera'],
      maxDuration: 30,
      camera: 'front',
      success: (res) => {
        console.log('选择图片成功:', res)
        const tempFilePath = res.tempFiles[0].tempFilePath
        
        this.setData({
          'form.avatar': tempFilePath
        })
        
        this.uploadAvatar(tempFilePath)
      },
      fail: (err) => {
        console.error('选择图片失败:', err)
        wx.showToast({
          title: '选择图片失败',
          icon: 'none'
        })
      }
    })
  },

  // 上传头像
  uploadAvatar(filePath) {
    const baseURL = app.globalData.baseURL
    if (!baseURL) {
      console.error('baseURL未配置')
      wx.showToast({
        title: '服务器配置错误',
        icon: 'none'
      })
      return
    }
    
    const uploadUrl = `${baseURL}/api/upload/avatar`
    console.log('完整上传URL:', uploadUrl)
    
    wx.showLoading({ title: '上传头像中...' })
    
    wx.uploadFile({
      url: uploadUrl,
      filePath: filePath,
      name: 'file',
      formData: {
        user_id: this.data.userInfo.id
      },
      success: (res) => {
        wx.hideLoading()
        console.log('头像上传响应状态:', res.statusCode)
        console.log('头像上传响应数据:', res.data)
        
        try {
          const data = JSON.parse(res.data)
          if (data.code === 200) {
            let avatarUrl = data.data.avatar_url || data.data.full_url
            
            if (avatarUrl && avatarUrl.startsWith('/')) {
              avatarUrl = baseURL + avatarUrl
            }
            
            if (avatarUrl) {
              this.setData({
                'form.avatar': avatarUrl
              })
              
              wx.showToast({
                title: '头像上传成功',
                icon: 'success'
              })
              
              console.log('头像URL已更新为:', avatarUrl)
            } else {
              throw new Error('服务器未返回有效头像URL')
            }
          } else {
            throw new Error(data.message || '上传失败')
          }
        } catch (error) {
          console.error('解析上传响应失败:', error)
          wx.showToast({
            title: '上传失败，请重试',
            icon: 'none'
          })
          
          this.setData({
            'form.avatar': '/images/default-avatar.png'
          })
        }
      },
      fail: (err) => {
        wx.hideLoading()
        console.error('上传头像失败详情:', err)
        wx.showToast({
          title: '上传失败，请检查网络',
          icon: 'none'
        })
        
        this.setData({
          'form.avatar': '/images/default-avatar.png'
        })
      }
    })
  },

  onBack() {
    if (this.data.fromLogin) {
      wx.showModal({
        title: '提示',
        content: '请先完善个人信息才能使用完整功能',
        showCancel: false,
        confirmText: '继续完善'
      })
      return
    }
    wx.navigateBack()
  },

  onNicknameInput(e) {
    const value = e.detail.value.trim()
    this.setData({
      'form.nickname': value
    })
  },

  onDepartmentInput(e) {
    const value = e.detail.value.trim()
    this.setData({
      'form.department': value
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
    console.log('选择运动类型:', sportType)
  },

  onLevelChange(e) {
    const index = parseInt(e.detail.value)
    const level = this.data.levels[index]
    
    console.log('选择等级:', {
      index: index,
      value: level.value,
      label: level.label
    })
    
    this.setData({
      'form.level': level.value,
      levelIndex: index,
      currentLevel: level.label
    })
    
    console.log('设置后的数据:', {
      formLevel: this.data.form.level,
      currentLevel: this.data.currentLevel
    })
  },

  onAvatarError(e) {
    console.log('头像加载失败:', e.detail.errMsg)
    this.setData({
      'form.avatar': '/images/default-avatar.png'
    })
  },

  validateForm() {
    const { nickname, skilled_sport, level } = this.data.form
    
    if (!nickname) {
      wx.showToast({ title: '请输入昵称', icon: 'none' })
      return false
    }

    if (nickname.length < 2) {
      wx.showToast({ title: '昵称至少2个字符', icon: 'none' })
      return false
    }

    if (!skilled_sport) {
      wx.showToast({ title: '请选择擅长运动', icon: 'none' })
      return false
    }

    if (!level) {
      wx.showToast({ title: '请选择水平等级', icon: 'none' })
      return false
    }

    return true
  },

  onSubmit() {
    if (!this.validateForm()) {
      return
    }

    this.setData({ isLoading: true })

    const submitData = {
      user_id: this.data.userInfo.id,
      nickname: this.data.form.nickname,
      skilled_sport: this.data.form.skilled_sport,
      level: this.data.form.level,
      department: this.data.form.department,
      avatar: this.data.form.avatar
    }

    console.log('🔄 提交用户资料数据:', submitData)

    request({
      url: '/api/user/profile',
      method: 'PUT',
      data: submitData
    }).then(res => {
      this.setData({ isLoading: false })
      console.log('✅ 后端响应:', res)
      
      if (res.code === 200) {
        const updatedUserInfo = {
          ...this.data.userInfo,
          ...res.data
        }
        
        app.globalData.userInfo = updatedUserInfo
        wx.setStorageSync('userInfo', updatedUserInfo)
        
        this.setData({
          userInfo: updatedUserInfo,
          'form.nickname': updatedUserInfo.nickname,
          'form.skilled_sport': updatedUserInfo.skilled_sport,
          'form.level': updatedUserInfo.level,
          'form.department': updatedUserInfo.department,
          'form.avatar': updatedUserInfo.avatar,
          currentLevel: this.getLevelLabel(updatedUserInfo.level)
        })
        
        wx.showToast({ 
          title: this.data.fromLogin ? '注册成功' : '保存成功', 
          icon: 'success' 
        })
        
        setTimeout(() => {
          if (this.data.fromLogin) {
            wx.reLaunch({ url: '/pages/index/index' })
          } else {
            wx.navigateBack()
          }
        }, 1500)
      } else {
        wx.showToast({ 
          title: res.message || (this.data.fromLogin ? '注册失败' : '保存失败'), 
          icon: 'none' 
        })
      }
    }).catch(err => {
      this.setData({ isLoading: false })
      console.error('❌ 请求失败:', err)
      wx.showToast({ 
        title: '网络错误，请重试', 
        icon: 'none' 
      })
    })
  },

  getLevelLabel(levelValue) {
    const levelMap = {
      'beginner': '初级',
      'intermediate': '中级', 
      'advanced': '高级'
    }
    return levelMap[levelValue] || '未设置'
  },

  onShareAppMessage() {
    return {
      title: '完善个人信息',
      path: '/pages/user/edit'
    }
  }
})