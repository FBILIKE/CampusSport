// pages/reportlist/index.js
const app = getApp()
const request = require('../../utils/request.js')

Page({
  data: {
    currentFilter: 'all',
    reports: [],
    filteredReports: [],
    page: 1,
    perPage: 10,
    hasMore: true,
    isLoading: false,
    userId: null,
    isCheckingLogin: false
  },

  onLoad() {
    console.log('举报记录页面加载')
    this.initPage()
  },

  onShow() {
    console.log('举报记录页面显示')
    // 页面显示时重新检查登录状态
    this.checkLoginAndLoadData()
  },

  // 初始化页面
  async initPage() {
    try {
      console.log('开始初始化页面...')
      this.setData({ isCheckingLogin: true })
      
      // 获取当前用户ID
      const userId = await this.getCurrentUserId()
      console.log('获取到的用户ID:', userId)
      
      if (!userId) {
        console.log('用户ID为空，显示登录要求')
        this.showLoginRequired()
        return
      }
      
      console.log('用户ID有效，设置数据并加载举报记录')
      this.setData({ 
        userId: userId,
        isCheckingLogin: false 
      })
      this.loadReports(true)
      
    } catch (error) {
      console.error('初始化页面失败:', error)
      this.setData({ isCheckingLogin: false })
      this.showError('页面初始化失败')
    }
  },

  // 检查登录状态并加载数据
  async checkLoginAndLoadData() {
    try {
      const userId = await this.getCurrentUserId()
      if (userId && userId !== this.data.userId) {
        // 用户ID发生变化，重新加载数据
        this.setData({ 
          userId: userId,
          page: 1, 
          hasMore: true 
        })
        this.loadReports(true)
      } else if (!userId) {
        // 用户未登录
        this.showLoginRequired()
      }
    } catch (error) {
      console.error('检查登录状态失败:', error)
    }
  },

  // 显示登录要求
  showLoginRequired() {
    // 防止重复弹窗
    if (this.data.showingLoginModal) return
    
    this.setData({ showingLoginModal: true })
    
    wx.showModal({
      title: '需要登录',
      content: '请先登录后再查看举报记录',
      confirmText: '去登录',
      cancelText: '取消',
      success: (res) => {
        this.setData({ showingLoginModal: false })
        if (res.confirm) {
          wx.navigateTo({
            url: '/pages/login/index'
          })
        } else {
          // 取消时返回上一页
          wx.navigateBack()
        }
      },
      fail: () => {
        this.setData({ showingLoginModal: false })
      }
    })
  },

  onPullDownRefresh() {
    this.setData({ page: 1, hasMore: true })
    this.loadReports(true).then(() => {
      wx.stopPullDownRefresh()
    }).catch(() => {
      wx.stopPullDownRefresh()
    })
  },

  // 筛选切换
  onFilterChange(e) {
    const filter = e.currentTarget.dataset.filter
    if (this.data.currentFilter === filter) return
    
    this.setData({ 
      currentFilter: filter,
      page: 1,
      hasMore: true
    })
    this.loadReports(true)
  },

  // 加载举报记录
  async loadReports(refresh = false) {
    const { page, perPage, currentFilter, userId, isLoading } = this.data
    
    // 再次检查用户ID
    if (!userId) {
      console.log('加载举报记录时用户ID为空')
      const currentUserId = await this.getCurrentUserId()
      if (!currentUserId) {
        this.showLoginRequired()
        return
      }
      this.setData({ userId: currentUserId })
    }
    
    if (isLoading) {
      console.log('正在加载中，跳过重复请求')
      return
    }

    console.log(`开始加载举报记录，页码: ${page}, 筛选: ${currentFilter}`)
    this.setData({ isLoading: true })

    try {
      // 使用无需认证的接口
      const result = await request({
        url: `/api/reports/user/${this.data.userId}`,
        method: 'GET',
        data: {
          page: page,
          per_page: perPage,
          status: currentFilter === 'all' ? '' : currentFilter
        }
      })

      console.log('举报记录响应:', result)

      if (result.code === 200) {
        const newReports = result.data.reports || []
        let reports = refresh ? newReports : [...this.data.reports, ...newReports]
        
        // 处理数据格式，确保所有必要字段都存在
        const processedReports = reports.map(report => ({
          id: report.id || '',
          reported_user_id: report.reported_user_id || '',
          report_type: report.report_type || 'other',
          content: report.content || '',
          evidence: report.evidence || '',
          status: report.status || 'pending',
          admin_notes: report.admin_notes || '',
          created_at: report.created_at || new Date().toISOString(),
          resolved_at: report.resolved_at || '',
          reported_user_info: report.reported_user_info || {
            id: report.reported_user_id,
            nickname: '未知用户',
            avatar: ''
          }
        }))
        
        this.setData({
          reports: processedReports,
          filteredReports: this.filterReports(processedReports, currentFilter),
          hasMore: result.data.has_more || false,
          isLoading: false
        })
        
        console.log(`加载成功，共 ${processedReports.length} 条记录`)
      } else {
        this.setData({ isLoading: false })
        console.error('API返回错误:', result.message)
        this.showError(result.message || '加载失败')
      }

    } catch (error) {
      console.error('加载举报记录失败:', error)
      this.setData({ isLoading: false })
      this.showError('网络错误，请重试')
    }
  },

  // 过滤举报记录
  filterReports(reports, filter) {
    if (filter === 'all') return reports
    return reports.filter(report => report.status === filter)
  },

  // 加载更多
  onLoadMore() {
    const { hasMore, isLoading } = this.data
    
    if (!hasMore) {
      console.log('没有更多数据')
      return
    }
    
    if (isLoading) {
      console.log('正在加载中')
      return
    }
    
    console.log('加载更多数据')
    this.setData({ page: this.data.page + 1 })
    this.loadReports(false)
  },

  // 查看举报详情
  onViewReportDetail(e) {
    const reportId = e.currentTarget.dataset.id
    if (reportId) {
      console.log('查看举报详情:', reportId)
      wx.navigateTo({
        url: `/pages/reportDetail/index?id=${reportId}`
      })
    } else {
      this.showError('无法查看详情')
    }
  },

  // 返回上一页
  onNavigateBack() {
    wx.navigateBack()
  },

  // 获取举报类型标签
  getReportTypeLabel(type) {
    const typeMap = {
      'inappropriate_speech': '不当言论',
      'harassment': '骚扰行为', 
      'false_information': '虚假信息',
      'spam_ad': '垃圾广告',
      'other': '其他'
    }
    return typeMap[type] || type
  },

  // 获取状态文本
  getStatusText(status) {
    const statusMap = {
      'pending': '待处理',
      'processing': '处理中', 
      'resolved': '已处理',
      'rejected': '已拒绝'
    }
    return statusMap[status] || status
  },

  // 获取状态样式类
  getStatusClass(status) {
    const classMap = {
      'pending': 'status-pending',
      'processing': 'status-processing',
      'resolved': 'status-resolved',
      'rejected': 'status-rejected'
    }
    return classMap[status] || 'status-pending'
  },

  // 格式化时间
  formatTime(timeString) {
    if (!timeString) return ''
    
    try {
      const date = new Date(timeString)
      if (isNaN(date.getTime())) return timeString
      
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
  },

  // 显示错误提示
  showError(message) {
    wx.showToast({
      title: message,
      icon: 'none',
      duration: 3000
    })
  },

  // 获取当前用户ID - 改进版本
  getCurrentUserId() {
    return new Promise((resolve) => {
      // 1. 首先检查全局数据
      if (app.globalData && app.globalData.userInfo && app.globalData.userInfo.id) {
        console.log('从全局数据获取用户ID:', app.globalData.userInfo.id)
        resolve(app.globalData.userInfo.id)
        return
      }
      
      // 2. 检查缓存
      wx.getStorage({
        key: 'userInfo',
        success: (res) => {
          if (res.data && res.data.id) {
            console.log('从缓存获取用户ID:', res.data.id)
            // 更新全局数据
            if (app.globalData) {
              app.globalData.userInfo = res.data
            }
            resolve(res.data.id)
          } else {
            console.log('缓存中未找到用户ID')
            resolve(null)
          }
        },
        fail: (error) => {
          console.log('获取缓存失败:', error)
          resolve(null)
        }
      })
    })
  },

  // 手动刷新
  onRefresh() {
    this.setData({ 
      page: 1, 
      hasMore: true,
      reports: [],
      filteredReports: []
    })
    this.loadReports(true)
  }
})