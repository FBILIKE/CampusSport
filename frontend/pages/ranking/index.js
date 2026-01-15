// pages/ranking/index.js
const app = getApp()
const request = require('../../utils/request.js')

Page({
  data: {
    currentTab: 'duration',
    durationRankings: [],
    activitiesRankings: [],
    currentRankings: [],
    myRank: null,
    isLoading: true
  },

  onLoad() {
    this.loadRankings('duration')
  },

  onTabChange(e) {
    const tab = e.currentTarget.dataset.tab
    this.setData({ currentTab: tab })
    this.updateCurrentRankings()
    this.loadRankings(tab)
  },

  updateCurrentRankings() {
    let rankings = []
    switch (this.data.currentTab) {
      case 'duration':
        rankings = this.data.durationRankings
        break
      case 'activities':
        rankings = this.data.activitiesRankings
        break
    }
    this.setData({ currentRankings: rankings })
  },

  loadRankings(type) {
    this.setData({ isLoading: true })
    
    let url = ''
    switch (type) {
      case 'duration':
        url = '/rankings/duration'
        break
      case 'activities':
        url = '/rankings/activities'
        break
    }
    
    request({
      url: url,
      method: 'GET'
    }).then(res => {
      if (res.code === 200) {
        const rankings = res.data.map((item, index) => ({
          ...item,
          rank: index + 1,
          isMe: item.id === (app.globalData.userInfo ? app.globalData.userInfo.id : null)
        }))
        
        // 找到自己的排名
        const myRank = rankings.find(item => item.isMe) || null
        
        switch (type) {
          case 'duration':
            this.setData({ 
              durationRankings: rankings,
              myRank: myRank
            })
            break
          case 'activities':
            this.setData({ 
              activitiesRankings: rankings,
              myRank: myRank
            })
            break
        }
        
        this.updateCurrentRankings()
      } else {
        // 如果API返回错误，使用空数组
        switch (type) {
          case 'duration':
            this.setData({ durationRankings: [] })
            break
          case 'activities':
            this.setData({ activitiesRankings: [] })
            break
        }
        this.updateCurrentRankings()
      }
      this.setData({ isLoading: false })
    }).catch(err => {
      console.error('加载排行榜失败:', err)
      this.setData({ isLoading: false })
      // 使用空数组
      switch (type) {
        case 'duration':
          this.setData({ durationRankings: [] })
          break
        case 'activities':
          this.setData({ activitiesRankings: [] })
          break
      }
      this.updateCurrentRankings()
      wx.showToast({ title: '加载失败', icon: 'none' })
    })
  },

  onRefresh() {
    this.loadRankings(this.data.currentTab)
  },

  onViewUserProfile(e) {
    const userId = e.currentTarget.dataset.id
    const userInfo = e.currentTarget.dataset.user
    // 跳转到用户详情页
    wx.navigateTo({
      url: `/pages/user/profile?id=${userId}`
    })
  }
})