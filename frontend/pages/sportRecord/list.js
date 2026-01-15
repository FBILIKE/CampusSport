// pages/sportRecord/list/list.js
Page({
  data: {
    userInfo: null,
    sportRecords: [],
    groupedRecords: [],
    currentFilter: 'all',
    searchKeyword: '',
    totalDuration: 0,
    totalRecords: 0,
    sportTypesCount: 0,
    page: 1,
    limit: 10,
    hasMore: true,
    loading: false,
    loadingMore: false,
    refreshing: false,
    allRecords: []
  },

  onLoad() {
    const userInfo = wx.getStorageSync('userInfo')
    this.setData({ userInfo: userInfo })
    this.loadSportRecords()
  },

  onShow() {
    this.setData({ page: 1, sportRecords: [] })
    this.loadSportRecords()
  },

  onPullDownRefresh() {
    this.onRefresh()
  },

  // 刷新数据
  onRefresh() {
    this.setData({ 
      page: 1, 
      sportRecords: [],
      refreshing: true 
    })
    this.loadSportRecords()
  },

  // 搜索输入
  onSearchInput(e) {
    this.setData({
      searchKeyword: e.detail.value
    })
    this.debounceSearch()
  },

  // 防抖搜索
  debounceSearch() {
    if (this.searchTimer) {
      clearTimeout(this.searchTimer)
    }
    this.searchTimer = setTimeout(() => {
      this.performSearch()
    }, 500)
  },

  // 执行搜索
  performSearch() {
    const { searchKeyword, allRecords } = this.data
    
    if (!searchKeyword || !searchKeyword.trim()) {
      this.setData({ 
        sportRecords: allRecords,
        groupedRecords: this.groupRecordsByDate(allRecords)
      })
      return
    }

    const keyword = searchKeyword.trim().toLowerCase()
    const filteredRecords = allRecords.filter(record => {
      return (
        record.sport_type.toLowerCase().includes(keyword) ||
        (record.notes && record.notes.toLowerCase().includes(keyword)) ||
        record.duration.toString().includes(keyword)
      )
    })

    this.setData({
      sportRecords: filteredRecords,
      groupedRecords: this.groupRecordsByDate(filteredRecords)
    })

    wx.showToast({
      title: `找到${filteredRecords.length}条记录`,
      icon: 'none',
      duration: 1500
    })
  },

  // 搜索确认
  onSearchConfirm() {
    if (this.searchTimer) {
      clearTimeout(this.searchTimer)
    }
    this.performSearch()
  },

  // 清除搜索
  clearSearch() {
    this.setData({
      searchKeyword: '',
      sportRecords: this.data.allRecords,
      groupedRecords: this.groupRecordsByDate(this.data.allRecords)
    })
  },

  // 加载运动记录
  loadSportRecords() {
    if (this.data.loading && !this.data.refreshing) return
    
    this.setData({ 
      loading: true,
      loadingMore: this.data.page > 1
    })
    
    const { page, limit, currentFilter, searchKeyword } = this.data
    const userInfo = this.data.userInfo
    
    if (!userInfo || !userInfo.id) {
      wx.showToast({ title: '请先登录', icon: 'none' })
      this.setData({ loading: false, refreshing: false })
      return
    }

    const params = {
      user_id: userInfo.id,
      page: page,
      limit: limit,
      time_filter: currentFilter
    }

    if (searchKeyword && searchKeyword.trim()) {
      params.keyword = searchKeyword.trim()
    }

    wx.request({
      url: `http://127.0.0.1:5000/api/sport-records`,
      method: 'GET',
      data: params,
      success: (res) => {
        if (res.data.code === 200) {
          const data = res.data.data
          const records = data.records || []
          
          const processedRecords = records.map(record => ({
            ...record,
            calories: this.calculateCalories(record.sport_type, record.duration)
          }))

          const newRecords = page === 1 ? processedRecords : [...this.data.sportRecords, ...processedRecords]
          const groupedRecords = this.groupRecordsByDate(newRecords)
          
          if (page === 1) {
            this.setData({
              allRecords: processedRecords
            })
          } else {
            this.setData({
              allRecords: [...this.data.allRecords, ...processedRecords]
            })
          }
          
          this.setData({
            sportRecords: newRecords,
            groupedRecords: groupedRecords,
            hasMore: records.length === limit,
            loading: false,
            loadingMore: false,
            refreshing: false,
            totalDuration: data.stats?.total_duration || 0,
            totalRecords: data.stats?.total_records || 0,
            sportTypesCount: data.stats?.sport_types_count || 0
          })

          if (this.data.refreshing) {
            wx.stopPullDownRefresh()
          }

          if (searchKeyword && searchKeyword.trim()) {
            this.performSearch()
          }
        } else {
          wx.showToast({ title: res.data.message || '加载失败', icon: 'none' })
          this.setData({ 
            loading: false, 
            loadingMore: false,
            refreshing: false 
          })
        }
      },
      fail: (err) => {
        console.error('请求失败:', err)
        wx.showToast({ title: '网络错误', icon: 'none' })
        this.setData({ 
          loading: false, 
          loadingMore: false,
          refreshing: false 
        })
      }
    })
  },

  // 按日期分组记录
  groupRecordsByDate(records) {
    const groups = {}
    
    records.forEach(record => {
      const date = this.formatGroupDate(record.record_date)
      if (!groups[date]) {
        groups[date] = []
      }
      groups[date].push(record)
    })

    return Object.keys(groups)
      .sort((a, b) => new Date(b) - new Date(a))
      .map(date => ({
        date: date,
        records: groups[date].sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
      }))
  },

  // 格式化分组日期
  formatGroupDate(dateString) {
    if (!dateString) return '未知日期'
    
    const date = new Date(dateString)
    const now = new Date()
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
    const recordDate = new Date(date.getFullYear(), date.getMonth(), date.getDate())
    
    const diffTime = today - recordDate
    const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24))
    
    if (diffDays === 0) return '今天'
    if (diffDays === 1) return '昨天'
    if (diffDays === 2) return '前天'
    if (diffDays < 7) return `${diffDays}天前`
    
    return `${date.getMonth() + 1}月${date.getDate()}日`
  },

  // 过滤条件改变
  onFilterChange(e) {
    const filter = e.currentTarget.dataset.filter
    this.setData({ 
      currentFilter: filter,
      page: 1,
      sportRecords: [],
      searchKeyword: ''
    })
    this.loadSportRecords()
  },

  // 查看记录详情
  // pages/sportRecord/list/list.js
// 查看记录详情
onViewRecordDetail(e) {
  console.log('点击事件触发', e)
  const recordId = e.currentTarget.dataset.id
  console.log('记录ID:', recordId)
  
  if (recordId) {
    console.log('准备跳转到详情页面')
    wx.navigateTo({
      url: `/pages/sportRecord/detail?id=${recordId}`,
      success: () => {
        console.log('跳转成功')
      },
      fail: (err) => {
        console.error('跳转失败:', err)
        wx.showToast({
          title: '跳转失败',
          icon: 'none'
        })
      }
    })
  } else {
    console.error('记录ID为空')
    wx.showToast({
      title: '记录ID错误',
      icon: 'none'
    })
  }
},
  // 添加记录
  onAddRecord() {
    wx.navigateTo({
      url: '/pages/sportRecord/create'
    })
  },

  // 加载更多
  onLoadMore() {
    if (!this.data.hasMore || this.data.loadingMore) return
    this.setData({ page: this.data.page + 1 })
    this.loadSportRecords()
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
  }
})