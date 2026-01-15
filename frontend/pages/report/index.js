// pages/report/index.js
const app = getApp()
const request = require('../../utils/request.js')

Page({
  data: {
    reportedUser: null,
    reportTypes: [
      { label: '不当言论', value: 'inappropriate_speech' },
      { label: '骚扰行为', value: 'harassment' },
      { label: '虚假信息', value: 'false_information' },
      { label: '垃圾广告', value: 'spam_ad' },
      { label: '其他违规', value: 'other' }
    ],
    reportTypeIndex: 0,
    form: {
      content: '',
      report_type: 'inappropriate_speech'
    },
    evidenceList: [],
    isSubmitting: false,
    canSubmit: false,
    userId: null,
    currentUserId: null
  },

  onLoad(options) {
    console.log('📋 举报页面参数:', options)
    
    const userId = options.user_id
    if (!userId) {
      this.showError('用户ID不能为空')
      return
    }
    
    this.setData({ userId })
    this.initPage()
  },

  // 初始化页面
  async initPage() {
    try {
      // 获取当前用户ID
      const currentUserId = await this.getCurrentUserId()
      if (!currentUserId) {
        this.showLoginRequired()
        return
      }
      
      this.setData({ currentUserId })
      
      // 加载被举报用户信息
      await this.loadUserInfo(this.data.userId)
      
    } catch (error) {
      console.error('初始化页面失败:', error)
      this.showError('页面初始化失败')
    }
  },

  // 显示登录要求
  showLoginRequired() {
    wx.showModal({
      title: '需要登录',
      content: '请先登录后再进行举报操作',
      confirmText: '去登录',
      cancelText: '取消',
      success: (res) => {
        if (res.confirm) {
          wx.navigateTo({
            url: '/pages/login/index'
          })
        } else {
          wx.navigateBack()
        }
      }
    })
  },

  // 提交举报 - 使用临时接口
  async submitReport() {
    const { form, userId, currentUserId, evidenceList, isSubmitting } = this.data
    
    if (isSubmitting) return
    
    // 验证数据
    if (!this.validateForm()) return

    this.setData({ isSubmitting: true })
    wx.showLoading({ title: '提交中...', mask: true })

    try {
      console.log('=== 开始提交举报 ===')
      console.log('举报人ID:', currentUserId)
      console.log('被举报人ID:', userId)
      console.log('举报类型:', form.report_type)
      console.log('举报内容:', form.content)

      // 1. 上传证据图片 - 使用临时接口
      const evidenceUrls = await this.uploadEvidenceImages()
      console.log('证据图片URL:', evidenceUrls)

      // 2. 构建举报数据
      const reportData = {
        reporter_id: parseInt(currentUserId),
        reported_user_id: parseInt(userId),
        report_type: form.report_type,
        content: form.content.trim(),
        evidence: evidenceUrls.length > 0 ? evidenceUrls.join(',') : ''
      }

      console.log('提交的举报数据:', reportData)

      // 3. 提交举报 - 使用临时接口
      const result = await request({
        url: '/reports',  // 使用临时接口
        method: 'POST',
        data: reportData
      })

      console.log('举报提交成功:', result)

      wx.hideLoading()
      this.setData({ isSubmitting: false })

      if (result.code === 200) {
        this.showSuccess('举报提交成功')
        
        // 延迟返回上一页
        setTimeout(() => {
          wx.navigateBack()
        }, 1500)
      } else {
        throw new Error(result.message || '提交失败')
      }

    } catch (error) {
      wx.hideLoading()
      this.setData({ isSubmitting: false })
      
      console.error('❌ 提交举报失败:', error)
      this.showError(error.message || '提交失败，请重试')
    }
  },

  // 验证表单
  validateForm() {
    const { form, currentUserId } = this.data

    if (!currentUserId) {
      this.showLoginRequired()
      return false
    }

    if (!form.content.trim()) {
      this.showError('请填写举报内容')
      return false
    }

    if (form.content.trim().length < 10) {
      this.showError('举报内容至少需要10个字')
      return false
    }

    if (form.content.trim().length > 500) {
      this.showError('举报内容不能超过500字')
      return false
    }

    return true
  },

  // 上传证据图片 - 使用临时接口
  async uploadEvidenceImages() {
    const { evidenceList } = this.data
    
    if (!evidenceList || evidenceList.length === 0) {
      return []
    }

    console.log(`开始上传 ${evidenceList.length} 张图片`)

    const uploadPromises = evidenceList.map(async (tempFilePath, index) => {
      return new Promise((resolve) => {
        // 使用临时图片上传接口
        const uploadUrl = 'http://127.0.0.1:5000/api/reports/upload'
        console.log(`上传图片 ${index + 1} 到: ${uploadUrl}`)
        
        wx.uploadFile({
          url: uploadUrl,
          filePath: tempFilePath,
          name: 'evidence',
          formData: {
            'type': 'report_evidence'
          },
          header: {
            'content-type': 'multipart/form-data'
          },
          success: (res) => {
            try {
              const data = JSON.parse(res.data)
              console.log(`图片 ${index + 1} 上传响应状态码:`, res.statusCode)
              console.log(`图片 ${index + 1} 上传响应:`, data)
              
              if (res.statusCode === 200 && data.code === 200 && data.data && data.data.url) {
                console.log(`✅ 图片 ${index + 1} 上传成功:`, data.data.url)
                resolve(data.data.url)
              } else {
                console.warn(`❌ 图片 ${index + 1} 上传失败:`, data.message || '上传失败')
                // 图片上传失败不影响举报提交
                resolve(null)
              }
            } catch (e) {
              console.error(`❌ 解析图片 ${index + 1} 响应失败:`, e)
              resolve(null)
            }
          },
          fail: (err) => {
            console.error(`❌ 图片 ${index + 1} 上传网络错误:`, err)
            // 图片上传失败不影响举报提交
            resolve(null)
          }
        })
      })
    })

    try {
      const results = await Promise.all(uploadPromises)
      const successfulUploads = results.filter(url => url !== null)
      console.log('图片上传完成，成功:', successfulUploads.length)
      return successfulUploads
    } catch (error) {
      console.error('图片上传过程出错:', error)
      return []
    }
  },

  // 加载被举报用户信息
  async loadUserInfo(userId) {
    wx.showLoading({ title: '加载中...' })
    
    try {
      const res = await request({
        url: `/users/${userId}`,
        method: 'GET'
      })

      wx.hideLoading()

      if (res.code === 200 && res.data) {
        this.setData({
          reportedUser: {
            id: userId,
            nickname: res.data.nickname || `用户${userId}`,
            username: res.data.username || `user${userId}`,
            department: res.data.department || '未知学院',
            avatar: res.data.avatar || '/images/default-avatar.png',
            displayLevel: this.getLevelText(res.data.level)
          }
        })
      } else {
        throw new Error(res.message || '获取用户信息失败')
      }
    } catch (error) {
      wx.hideLoading()
      console.error('加载用户信息失败:', error)
      this.setDefaultUserData(userId)
    }
  },

  // 设置默认用户数据
  setDefaultUserData(userId) {
    this.setData({
      reportedUser: {
        id: userId,
        nickname: `用户${userId}`,
        username: `user${userId}`,
        department: '未知学院',
        avatar: '/images/default-avatar.png',
        displayLevel: '未设置'
      }
    })
  },

  // 显示成功提示
  showSuccess(message) {
    wx.showToast({
      title: message,
      icon: 'success',
      duration: 2000
    })
  },

  // 显示错误提示
  showError(message) {
    wx.showToast({
      title: message,
      icon: 'none',
      duration: 3000
    })
  },

  // 等级文本转换
  getLevelText(level) {
    if (level === null || level === undefined || level === '') {
      return '未设置'
    }
    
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
      '5': '专业'
    }
    
    return levelMap[String(level).toLowerCase().trim()] || '未设置'
  },

  // 举报类型改变
  onReportTypeChange(e) {
    const index = parseInt(e.detail.value)
    const selectedType = this.data.reportTypes[index]
    
    console.log('选择的举报类型:', selectedType)
    
    this.setData({
      reportTypeIndex: index,
      'form.report_type': selectedType.value
    })
    this.checkSubmitAbility()
  },

  // 内容输入
  onContentInput(e) {
    this.setData({
      'form.content': e.detail.value
    })
    this.checkSubmitAbility()
  },

  // 检查提交能力
  checkSubmitAbility() {
    const { content } = this.data.form
    const canSubmit = content.length >= 10 && content.length <= 500
    this.setData({ canSubmit })
  },

  // 选择证据图片
  onChooseEvidence() {
    const { evidenceList } = this.data
    
    if (evidenceList.length >= 3) {
      this.showError('最多上传3张图片')
      return
    }

    wx.chooseImage({
      count: 3 - evidenceList.length,
      sizeType: ['compressed'],
      sourceType: ['album', 'camera'],
      success: (res) => {
        console.log('选择图片成功:', res.tempFilePaths)
        this.setData({
          evidenceList: [...evidenceList, ...res.tempFilePaths]
        })
      },
      fail: (err) => {
        console.error('选择图片失败:', err)
        this.showError('选择图片失败')
      }
    })
  },

  // 预览图片
  previewImage(e) {
    const index = e.currentTarget.dataset.index
    const urls = this.data.evidenceList
    
    if (urls && urls.length > 0) {
      wx.previewImage({
        current: urls[index],
        urls: urls
      })
    }
  },

  // 删除图片
  deleteImage(e) {
    const index = e.currentTarget.dataset.index
    const { evidenceList } = this.data
    
    wx.showModal({
      title: '确认删除',
      content: '确定要删除这张图片吗？',
      success: (res) => {
        if (res.confirm && evidenceList && evidenceList.length > index) {
          evidenceList.splice(index, 1)
          this.setData({ evidenceList })
        }
      }
    })
  },

  // 提交按钮点击
  onSubmit() {
    const { isSubmitting } = this.data
    
    if (isSubmitting) return

    wx.showModal({
      title: '确认提交',
      content: '确定要提交举报吗？提交后管理员将在24小时内处理。',
      confirmColor: '#FF4444',
      success: (res) => {
        if (res.confirm) {
          this.submitReport()
        }
      }
    })
  },

  // 获取当前用户ID
  getCurrentUserId() {
    return new Promise((resolve) => {
      // 先从全局数据获取
      if (app.globalData?.userInfo?.id) {
        resolve(app.globalData.userInfo.id)
        return
      }
      
      // 从缓存获取
      wx.getStorage({
        key: 'userInfo',
        success: (res) => {
          if (res.data?.id) {
            // 更新全局数据
            if (app.globalData) {
              app.globalData.userInfo = res.data
            }
            resolve(res.data.id)
          } else {
            resolve(null)
          }
        },
        fail: () => {
          resolve(null)
        }
      })
    })
  }
})