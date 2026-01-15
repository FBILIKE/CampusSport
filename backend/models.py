from flask_sqlalchemy import SQLAlchemy
from datetime import datetime
import json

db = SQLAlchemy()

class User(db.Model):
    __tablename__ = 'users'
    
    id = db.Column(db.Integer, primary_key=True)
    username = db.Column(db.String(80), unique=True, nullable=False)
    password = db.Column(db.String(120), nullable=False)
    nickname = db.Column(db.String(80))
    avatar = db.Column(db.String(200))
    skilled_sport = db.Column(db.String(100))
    level = db.Column(db.String(20), default='beginner')
    department = db.Column(db.String(100))
    total_sport_duration = db.Column(db.Integer, default=0)
    total_activities = db.Column(db.Integer, default=0)
    is_banned = db.Column(db.Integer, default=0)
    is_admin = db.Column(db.Integer, default=0)  # 新增字段
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    
    # 关系
    created_activities = db.relationship('Activity', backref='creator', lazy=True)
    participants = db.relationship('ActivityParticipant', backref='user', lazy=True)
    sent_messages = db.relationship('Message', foreign_keys='Message.sender_id', backref='sender', lazy=True)
    received_messages = db.relationship('Message', foreign_keys='Message.receiver_id', backref='receiver', lazy=True)
    friendships = db.relationship('Friendship', foreign_keys='Friendship.user_id', backref='user', lazy=True)
    sport_records = db.relationship('SportRecord', backref='user', lazy=True)
    reports_made = db.relationship('Report', foreign_keys='Report.reporter_id', backref='reporter', lazy=True)
    reports_received = db.relationship('Report', foreign_keys='Report.reported_user_id', backref='reported_user', lazy=True)
    
    def to_dict(self):
        # 处理头像路径
        avatar_url = self.avatar
        if avatar_url:
            # 如果是相对路径，转换为绝对URL
            if avatar_url.startswith('tmp/') or avatar_url.startswith('uploads/'):
                avatar_url = f"/{avatar_url}"
            elif not avatar_url.startswith(('http://', 'https://', '/')):
                avatar_url = f"/avatars/{avatar_url}"
        
        return {
            'id': self.id,
            'username': self.username,
            'nickname': self.nickname,
            'avatar': avatar_url,  # 使用处理后的路径
            'skilled_sport': self.skilled_sport,
            'level': self.level,
            'department': self.department,
            'total_sport_duration': self.total_sport_duration,
            'total_activities': self.total_activities,
            'is_banned': self.is_banned,
            'created_at': self.created_at.isoformat() if self.created_at else None,
        }
class Activity(db.Model):
    __tablename__ = 'activities'
    
    id = db.Column(db.Integer, primary_key=True)
    sport_type = db.Column(db.String(50), nullable=False)  # 运动类型
    title = db.Column(db.String(100), nullable=False)
    activity_time = db.Column(db.DateTime, nullable=False)
    location = db.Column(db.String(200), nullable=False)
    max_participants = db.Column(db.Integer, nullable=False)
    description = db.Column(db.Text)
    status = db.Column(db.String(20), default='pending')  # pending, approved, rejected, ended
    creator_id = db.Column(db.Integer, db.ForeignKey('users.id'), nullable=False)
    created_at = db.Column(db.DateTime, default=datetime.now)
    
    # 关系
    participants = db.relationship('ActivityParticipant', backref='activity', lazy=True)
    comments = db.relationship('ActivityComment', backref='activity', lazy=True)
    
    def to_dict(self):
        return {
            'id': self.id,
            'sport_type': self.sport_type,
            'title': self.title,
            'activity_time': self.activity_time.isoformat() if self.activity_time else None,
            'location': self.location,
            'max_participants': self.max_participants,
            'description': self.description,
            'status': self.status,
            'creator_id': self.creator_id,
            'creator_nickname': self.creator.nickname if self.creator else None,
            'current_participants': len([p for p in self.participants if p.status == 'joined']),
            'created_at': self.created_at.isoformat() if self.created_at else None
        }

class ActivityParticipant(db.Model):
    __tablename__ = 'activity_participants'
    
    id = db.Column(db.Integer, primary_key=True)
    activity_id = db.Column(db.Integer, db.ForeignKey('activities.id'), nullable=False)
    user_id = db.Column(db.Integer, db.ForeignKey('users.id'), nullable=False)
    status = db.Column(db.String(20), default='joined')  # joined, cancelled
    joined_at = db.Column(db.DateTime, default=datetime.now)
    
    def to_dict(self):
        return {
            'id': self.id,
            'activity_id': self.activity_id,
            'user_id': self.user_id,
            'user_nickname': self.user.nickname if self.user else None,
            'status': self.status,
            'joined_at': self.joined_at.isoformat() if self.joined_at else None
        }

class ActivityComment(db.Model):
    __tablename__ = 'activity_comments'
    
    id = db.Column(db.Integer, primary_key=True)
    activity_id = db.Column(db.Integer, db.ForeignKey('activities.id'), nullable=False)
    user_id = db.Column(db.Integer, db.ForeignKey('users.id'), nullable=False)
    parent_id = db.Column(db.Integer, db.ForeignKey('activity_comments.id'), nullable=True)
    reply_to_user_id = db.Column(db.Integer, db.ForeignKey('users.id'), nullable=True)
    root_id = db.Column(db.Integer, db.ForeignKey('activity_comments.id'), nullable=True)
    content = db.Column(db.Text, nullable=False)
    original_content = db.Column(db.Text)
    has_sensitive_words = db.Column(db.Boolean, default=False)
    is_edited = db.Column(db.Boolean, default=False)
    reply_count = db.Column(db.Integer, default=0)
    created_at = db.Column(db.DateTime, default=datetime.now)
    updated_at = db.Column(db.DateTime, default=datetime.now, onupdate=datetime.now)
    
    # 关系定义
    user = db.relationship('User', foreign_keys=[user_id], backref='comments')
    reply_to_user = db.relationship('User', foreign_keys=[reply_to_user_id])
    parent = db.relationship('ActivityComment', remote_side=[id], backref='replies', foreign_keys=[parent_id])
    root = db.relationship('ActivityComment', remote_side=[id], foreign_keys=[root_id])
    
    def to_dict(self):
        return {
            'id': self.id,
            'activity_id': self.activity_id,
            'user_id': self.user_id,
            'parent_id': self.parent_id,
            'reply_to_user_id': self.reply_to_user_id,
            'root_id': self.root_id,
            'user_nickname': self.user.nickname if self.user else None,
            'user_avatar': self.user.avatar if self.user else None,
            'reply_to_nickname': self.reply_to_user.nickname if self.reply_to_user else None,
            'content': self.content,
            'original_content': self.original_content,
            'has_sensitive_words': self.has_sensitive_words,
            'is_edited': self.is_edited,
            'reply_count': self.reply_count,
            'created_at': self.created_at.isoformat() if self.created_at else None,
            'updated_at': self.updated_at.isoformat() if self.updated_at else None
        }
    
class Message(db.Model):
    __tablename__ = 'messages'
    
    id = db.Column(db.Integer, primary_key=True)
    sender_id = db.Column(db.Integer, db.ForeignKey('users.id'), nullable=False)
    receiver_id = db.Column(db.Integer, db.ForeignKey('users.id'), nullable=False)
    content = db.Column(db.Text, nullable=False)
    message_type = db.Column(db.String(20), default='text')  # text, image, system
    is_read = db.Column(db.Boolean, default=False)
    created_at = db.Column(db.DateTime, default=datetime.now)
    
    def to_dict(self):
        return {
            'id': self.id,
            'sender_id': self.sender_id,
            'sender_nickname': self.sender.nickname if self.sender else None,
            'receiver_id': self.receiver_id,
            'receiver_nickname': self.receiver.nickname if self.receiver else None,
            'content': self.content,
            'message_type': self.message_type,
            'is_read': self.is_read,
            'created_at': self.created_at.isoformat() if self.created_at else None
        }

class Friendship(db.Model):
    __tablename__ = 'friendships'
    
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey('users.id'), nullable=False)
    friend_id = db.Column(db.Integer, db.ForeignKey('users.id'), nullable=False)
    status = db.Column(db.String(20), default='pending')  # pending, accepted, rejected
    created_at = db.Column(db.DateTime, default=datetime.now)
    
    def to_dict(self):
        return {
            'id': self.id,
            'user_id': self.user_id,
            'friend_id': self.friend_id,
            'status': self.status,
            'created_at': self.created_at.isoformat() if self.created_at else None
        }
    # 移除 friend_nickname 和 friend_avatar，因为它们依赖不存在的 friend 关系
    
class SensitiveWord(db.Model):
    __tablename__ = 'sensitive_words'
    
    id = db.Column(db.Integer, primary_key=True)
    word = db.Column(db.String(100), nullable=False, comment='敏感词')
    level = db.Column(db.String(20), default='warning', comment='敏感级别：warning, block')
    replacement = db.Column(db.String(100), comment='替换词')
    is_active = db.Column(db.Boolean, default=True, comment='是否启用')
    created_by = db.Column(db.Integer, db.ForeignKey('users.id'), nullable=False, comment='创建者ID')
    created_at = db.Column(db.DateTime, default=datetime.now)
    updated_at = db.Column(db.DateTime, default=datetime.now, onupdate=datetime.now)
    
    # 关系
    creator = db.relationship('User', foreign_keys=[created_by], backref='created_sensitive_words')
    
    def to_dict(self):
        return {
            'id': self.id,
            'word': self.word,
            'level': self.level,
            'replacement': self.replacement,
            'is_active': self.is_active,
            'created_by': self.created_by,
            'created_at': self.created_at.isoformat() if self.created_at else None,
            'updated_at': self.updated_at.isoformat() if self.updated_at else None,
            'creator_name': self.creator.nickname if self.creator else '系统'
        }

class SportRecord(db.Model):
    __tablename__ = 'sport_records'
    
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey('users.id'), nullable=False)
    activity_id = db.Column(db.Integer, db.ForeignKey('activities.id'))
    duration = db.Column(db.Integer, nullable=False)  # 运动时长（分钟）
    sport_type = db.Column(db.String(50), nullable=False)
    record_date = db.Column(db.Date, nullable=False)
    notes = db.Column(db.Text)
    created_at = db.Column(db.DateTime, default=datetime.now)
    
    def to_dict(self):
        return {
            'id': self.id,
            'user_id': self.user_id,
            'activity_id': self.activity_id,
            'duration': self.duration,
            'sport_type': self.sport_type,
            'record_date': self.record_date.isoformat() if self.record_date else None,
            'notes': self.notes,
            'created_at': self.created_at.isoformat() if self.created_at else None
        }

class Report(db.Model):
    __tablename__ = 'reports'
    
    id = db.Column(db.Integer, primary_key=True)
    reporter_id = db.Column(db.Integer, db.ForeignKey('users.id'), nullable=False)
    reported_user_id = db.Column(db.Integer, db.ForeignKey('users.id'), nullable=False)
    report_type = db.Column(db.String(50), nullable=False)  # 举报类型
    content = db.Column(db.Text, nullable=False)
    evidence = db.Column(db.String(500))  # 证据图片等
    status = db.Column(db.String(20), default='pending')  # pending, processing, resolved
    admin_notes = db.Column(db.Text)
    created_at = db.Column(db.DateTime, default=datetime.now)
    resolved_at = db.Column(db.DateTime)
    
    def to_dict(self):
        return {
            'id': self.id,
            'reporter_id': self.reporter_id,
            'reporter_nickname': self.reporter.nickname if self.reporter else None,
            'reported_user_id': self.reported_user_id,
            'reported_user_nickname': self.reported_user.nickname if self.reported_user else None,
            'report_type': self.report_type,
            'content': self.content,
            'evidence': self.evidence,
            'status': self.status,
            'admin_notes': self.admin_notes,
            'created_at': self.created_at.isoformat() if self.created_at else None,
            'resolved_at': self.resolved_at.isoformat() if self.resolved_at else None
        }
    REPORT_TYPE_MAPPING = {
        'inappropriate_speech': '不当言论',
        'harassment': '骚扰行为',
        'false_information': '虚假信息',
        'spam_ad': '垃圾广告',
        'other': '其他'
    }
    
    @property
    def report_type_display(self):
        return self.REPORT_TYPE_MAPPING.get(self.report_type, self.report_type)

class Announcement(db.Model):
    __tablename__ = 'announcements'
    
    id = db.Column(db.Integer, primary_key=True)
    title = db.Column(db.String(200), nullable=False)
    content = db.Column(db.Text, nullable=False)
    publisher_id = db.Column(db.Integer, db.ForeignKey('users.id'), nullable=False)
    is_active = db.Column(db.Boolean, default=True)
    created_at = db.Column(db.DateTime, default=datetime.now)
    updated_at = db.Column(db.DateTime, default=datetime.now, onupdate=datetime.now)
    
    # 添加关系
    publisher = db.relationship('User', backref='published_announcements')
    
    def to_dict(self):
        return {
            'id': self.id,
            'title': self.title,
            'content': self.content,
            'publisher_id': self.publisher_id,
            'publisher_nickname': self.publisher.nickname if self.publisher else '系统',
            'is_active': self.is_active,
            'created_at': self.created_at.isoformat() if self.created_at else None,
            'updated_at': self.updated_at.isoformat() if self.updated_at else None
        }


# 在 models.py 中添加 ActivityMatchNotification 模型
class ActivityMatchNotification(db.Model):
    __tablename__ = 'activity_match_notifications'
    
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey('users.id'), nullable=False)
    activity_id = db.Column(db.Integer, db.ForeignKey('activities.id'), nullable=False)
    sport_type = db.Column(db.String(50), nullable=False)  # 匹配的运动类型
    is_read = db.Column(db.Boolean, default=False)  # 是否已读
    notified = db.Column(db.Boolean, default=False)  # 是否已经通知过用户
    created_at = db.Column(db.DateTime, default=datetime.now)
    
    # 关系
    user = db.relationship('User', backref='activity_match_notifications')
    activity = db.relationship('Activity', backref='match_notifications')
    
    def to_dict(self):
        return {
            'id': self.id,
            'user_id': self.user_id,
            'activity_id': self.activity_id,
            'sport_type': self.sport_type,
            'is_read': self.is_read,
            'notified': self.notified,
            'created_at': self.created_at.isoformat() if self.created_at else None,
            'activity_title': self.activity.title if self.activity else None,
            'activity_time': self.activity.activity_time.isoformat() if self.activity and self.activity.activity_time else None,
            'activity_location': self.activity.location if self.activity else None,
            'creator_nickname': self.activity.creator.nickname if self.activity and self.activity.creator else None
        }