// pages/user/friends.js
const app = getApp()
const request = require('../../utils/request.js')

Page({
  data: {
    searchKeyword: '',
    searchResult: null,
    isFriend: false,
    friends: [],
    loading: true
  },

  onLoad() {
    this.loadFriends()
  },

  onShow() {
    this.loadFriends()
  },

  onSearchInput(e) {
    this.setData({
      searchKeyword: e.detail.value
    })
  },

  onSearch() {
    const keyword = this.data.searchKeyword.trim()
    if (!keyword) {
      wx.showToast({
        title: '请输入搜索关键词',
        icon: 'none'
      })
      return
    }

    wx.showLoading({ title: '搜索中...' })

    request({
      url: `/users/search`,
      method: 'GET',
      data: {
        keyword: keyword
      }
    }).then(res => {
      wx.hideLoading()
      if (res.code === 200 && res.data) {
        this.setData({
          searchResult: res.data,
          isFriend: this.checkIsFriend(res.data.id)
        })
      } else {
        this.setData({
          searchResult: null
        })
        wx.showToast({
          title: '未找到用户',
          icon: 'none'
        })
      }
    }).catch(err => {
      wx.hideLoading()
      this.setData({
        searchResult: null
      })
      wx.showToast({
        title: '搜索失败',
        icon: 'none'
      })
    })
  },

  onAddFriend() {
    if (!this.data.searchResult) return

    if (this.data.isFriend) {
      wx.showToast({
        title: '已经是好友了',
        icon: 'none'
      })
      return
    }

    wx.showModal({
      title: '添加好友',
      content: `确定要添加 ${this.data.searchResult.nickname} 为好友吗？`,
      success: (res) => {
        if (res.confirm) {
          request({
            url: '/friends/requests',
            method: 'POST',
            data: {
              user_id: app.globalData.userInfo.id,
              friend_id: this.data.searchResult.id
            }
          }).then(res => {
            if (res.code === 200) {
              wx.showToast({
                title: '好友请求已发送',
                icon: 'success'
              })
              this.setData({
                isFriend: true
              })
            } else {
              wx.showToast({
                title: res.message || '发送失败',
                icon: 'none'
              })
            }
          })
        }
      }
    })
  },

  loadFriends() {
    if (!app.globalData.userInfo) return

    request({
      url: '/friends',
      method: 'GET',
      data: {
        user_id: app.globalData.userInfo.id
      }
    }).then(res => {
      if (res.code === 200) {
        this.setData({
          friends: res.data,
          loading: false
        })
      } else {
        this.setData({
          friends: [],
          loading: false
        })
      }
    }).catch(err => {
      console.error('加载好友列表失败:', err)
      this.setData({
        friends: [],
        loading: false
      })
    })
  },

  checkIsFriend(userId) {
    return this.data.friends.some(friend => friend.id === userId)
  },

  onStartChat(e) {
    const friend = e.currentTarget.dataset.friend
    wx.navigateTo({
      url: `/pages/chat/index?friend_id=${friend.id}`
    })
  },

  onDeleteFriend(e) {
    const friendId = e.currentTarget.dataset.friendId
    const friend = this.data.friends.find(f => f.id === friendId)
    
    if (!friend) return

    wx.showModal({
      title: '删除好友',
      content: `确定要删除好友 ${friend.nickname} 吗？`,
      success: (res) => {
        if (res.confirm) {
          request({
            url: `/friends/${friendId}`,
            method: 'DELETE',
            data: {
              user_id: app.globalData.userInfo.id
            }
          }).then(res => {
            if (res.code === 200) {
              wx.showToast({
                title: '删除成功',
                icon: 'success'
              })
              this.loadFriends()
            } else {
              wx.showToast({
                title: res.message || '删除失败',
                icon: 'none'
              })
            }
          })
        }
      }
    })
  }
})