// pages/reportDetail/index.js
const app = getApp()
const request = require('../../utils/request.js')

Page({
  data: {
    reportId: null,
    reportData: {},
    isLoading: false,
    reportTypeLabel: '',
    statusText: ''
  },

  onLoad(options) {
    console.log('举报详情页面参数:', options)
    
    if (options && options.id) {
      this.setData({ reportId: options.id })
      this.loadReportDetail()
    } else {
      this.showError('举报ID不存在')
      setTimeout(() => {
        wx.navigateBack()
      }, 1500)
    }
  },

  // 加载举报详情
  // 在 loadReportDetail 方法中添加更详细的错误处理
async loadReportDetail() {
  if (!this.data.reportId) return
  
  this.setData({ isLoading: true })
  
  try {
    const result = await request({
      url: `/api/reports/${this.data.reportId}`,
      method: 'GET'
    })

    console.log('举报详情响应:', result)

    if (result.code === 200 && result.data) {
      const reportData = result.data
      this.setData({
        reportData: reportData,
        reportTypeLabel: this.getReportTypeLabel(reportData.report_type),
        statusText: this.getStatusText(reportData.status),
        isLoading: false
      })
    } else if (result.code === 404) {
      this.setData({ isLoading: false })
      this.showError('举报记录不存在')
      setTimeout(() => {
        wx.navigateBack()
      }, 2000)
    } else {
      this.setData({ isLoading: false })
      this.showError(result.message || '加载失败')
    }

  } catch (error) {
    console.error('加载举报详情失败:', error)
    this.setData({ isLoading: false })
    
    if (error.statusCode === 404) {
      this.showError('举报记录不存在')
    } else if (error.statusCode === 405) {
      this.showError('接口不存在，请检查后端服务')
    } else {
      this.showError('网络错误，请重试')
    }
  }
},

  // 删除举报记录
  onDeleteReport() {
    if (!this.data.reportData.id) return
    
    wx.showModal({
      title: '确认删除',
      content: '确定要删除这条举报记录吗？删除后无法恢复',
      confirmText: '删除',
      confirmColor: '#FF3B30',
      cancelText: '取消',
      success: async (res) => {
        if (res.confirm) {
          await this.deleteReport()
        }
      }
    })
  },

  // 执行删除操作
  async deleteReport() {
    this.setData({ isLoading: true })
    
    try {
      const result = await request({
        url: `/api/reports/${this.data.reportId}`,
        method: 'DELETE'
      })

      console.log('删除举报响应:', result)

      if (result.code === 200) {
        wx.showToast({
          title: '删除成功',
          icon: 'success',
          duration: 1500
        })
        
        // 删除成功后返回上一页
        setTimeout(() => {
          const pages = getCurrentPages()
          if (pages.length > 1) {
            const prevPage = pages[pages.length - 2]
            // 触发上一页刷新数据
            if (prevPage && prevPage.loadReports) {
              prevPage.loadReports(true)
            }
          }
          wx.navigateBack()
        }, 1500)
      } else {
        this.setData({ isLoading: false })
        this.showError(result.message || '删除失败')
      }

    } catch (error) {
      console.error('删除举报失败:', error)
      this.setData({ isLoading: false })
      this.showError('网络错误，删除失败')
    }
  },

  // 预览图片
  previewImage(e) {
    const src = e.currentTarget.dataset.src
    if (src) {
      wx.previewImage({
        urls: [src],
        current: src
      })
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

  // 格式化时间
  formatTime(timeString) {
    if (!timeString) return ''
    
    try {
      const date = new Date(timeString)
      if (isNaN(date.getTime())) return timeString
      
      const year = date.getFullYear()
      const month = (date.getMonth() + 1).toString().padStart(2, '0')
      const day = date.getDate().toString().padStart(2, '0')
      const hours = date.getHours().toString().padStart(2, '0')
      const minutes = date.getMinutes().toString().padStart(2, '0')
      
      return `${year}-${month}-${day} ${hours}:${minutes}`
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
  }
})