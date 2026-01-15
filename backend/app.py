from ctypes import alignment
from tkinter.font import Font
from urllib.parse import urljoin
import uuid
import json  # 添加json导入
import time  # Python标准库的time
from flask import Flask, current_app, g, json, logging, make_response, request, jsonify, send_file, send_from_directory, session, render_template, redirect, url_for
from flask_cors import CORS
from models import ActivityMatchNotification, SensitiveWord, db, User, Activity, ActivityParticipant, ActivityComment, Message, Friendship, SportRecord, Report, Announcement
from datetime import date, datetime, time, timedelta
import config
import os
from werkzeug.utils import secure_filename
from sqlalchemy import or_, and_, desc, func
from flask_jwt_extended import JWTManager, jwt_required, create_access_token, get_jwt_identity
from functools import wraps
import pandas as pd
from flask import request, jsonify, send_file
import io
from werkzeug.security import generate_password_hash
from flask import request, jsonify, send_file
from openpyxl.styles import Alignment, Font


app = Flask(__name__)
app.config.from_object(config.Config)
app.config['SECRET_KEY'] = 'your-admin-secret-key-123'

# 初始化数据库
db.init_app(app)
CORS(app)

# 创建数据库表
with app.app_context():
    db.create_all()

# 配置图片上传路径
UPLOAD_FOLDER = 'uploads'
AVATAR_FOLDER = os.path.join(UPLOAD_FOLDER, 'avatars')

# 确保上传目录存在
if not os.path.exists(UPLOAD_FOLDER):
    os.makedirs(UPLOAD_FOLDER)
if not os.path.exists(AVATAR_FOLDER):
    os.makedirs(AVATAR_FOLDER)

app.config['UPLOAD_FOLDER'] = UPLOAD_FOLDER
app.config['AVATAR_FOLDER'] = AVATAR_FOLDER
app.config['MAX_CONTENT_LENGTH'] = 16 * 1024 * 1024  # 16MB

# 允许的文件扩展名
ALLOWED_EXTENSIONS = {'png', 'jpg', 'jpeg', 'gif'}

def allowed_file(filename):
    return '.' in filename and \
        filename.rsplit('.', 1)[1].lower() in ALLOWED_EXTENSIONS

# 静态文件路由
@app.route('/uploads/<path:filename>')
def serve_uploaded_file(filename):
    return send_from_directory(app.config['UPLOAD_FOLDER'], filename)

@app.route('/avatars/<path:filename>')
def serve_avatar(filename):
    return send_from_directory(app.config['AVATAR_FOLDER'], filename)

from functools import wraps

# 登录验证装饰器
def login_required(f):
    @wraps(f)
    def decorated_function(*args, **kwargs):
        if 'user_id' not in session:
            return jsonify({'success': False, 'error': '请先登录'}), 401
        return f(*args, **kwargs)
    return decorated_function

# ==================== 管理员认证系统 ====================


# ==================== 管理员权限装饰器 ====================
def admin_required(f):
    """管理员权限验证装饰器"""
    @wraps(f)
    def decorated_function(*args, **kwargs):
        # 检查是否登录
        if not session.get('admin_logged_in'):
            print("❌ 未登录，重定向到登录页")
            return redirect(url_for('admin_login'))
        
        # 检查是否是管理员
        admin_username = session.get('admin_username')
        if admin_username:
            user = User.query.filter_by(username=admin_username).first()
            if user and not user.is_admin:
                print(f"❌ 权限验证失败: {admin_username} 不是管理员")
                session.clear()  # 清除会话
                return redirect(url_for('admin_login'))
        
        print(f"✅ 管理员权限验证通过: {admin_username}")
        return f(*args, **kwargs)
    return decorated_function

@app.route('/admin/login', methods=['GET', 'POST'])
def admin_login():
    """管理员登录"""
    if request.method == 'GET':
        # 如果已经登录，重定向到仪表板
        if session.get('admin_logged_in'):
            return redirect(url_for('admin_dashboard'))
        return render_template('login.html')
    
    # POST 请求 - 处理登录
    try:
        username = request.form.get('username')
        password = request.form.get('password')
        
        print(f"收到管理员登录请求: username={username}, password={password}")
        
        if not username or not password:
            return jsonify({
                'success': False,
                'message': '用户名和密码不能为空'
            })
        
        # 查找用户
        user = User.query.filter_by(username=username).first()
        
        if not user:
            print(f"❌ 用户不存在: {username}")
            return jsonify({
                'success': False,
                'message': '用户名或密码错误'
            })
        
        # 验证密码
        if user.password != password:
            print(f"❌ 密码错误: {username}")
            return jsonify({
                'success': False,
                'message': '用户名或密码错误'
            })
        
        # 🔐 检查用户是否是管理员
        if not user.is_admin:
            print(f"❌ 权限不足: {username} 不是管理员")
            return jsonify({
                'success': False,
                'message': '权限不足，只有管理员可以登录后台系统'
            })
        
        # 登录成功
        session['admin_logged_in'] = True
        session['admin_username'] = user.username
        session['admin_id'] = user.id
        
        print(f"✅ 管理员登录成功: {username}")
        
        return jsonify({
            'success': True,
            'message': '登录成功',
            'data': {
                'username': user.username,
                'nickname': user.nickname
            }
        })
        
    except Exception as e:
        print(f"❌ 登录失败: {str(e)}")
        return jsonify({
            'success': False,
            'message': f'登录失败: {str(e)}'
        })
@app.before_request
def check_admin_permission():
    """全局管理员权限检查"""
    # 只检查管理员路由
    if request.path.startswith('/admin') and not request.path.startswith('/admin/login'):
        if session.get('admin_logged_in'):
            admin_username = session.get('admin_username')
            if admin_username:
                user = User.query.filter_by(username=admin_username).first()
                if user and not user.is_admin:
                    print(f"❌ 全局权限检查失败: {admin_username} 不是管理员")
                    session.clear()
                    return redirect(url_for('admin_login'))


# 修改管理员首页路由 - 总是重定向到登录页面
@app.route('/admin')
def admin_index():
    """管理员首页"""
    # 总是重定向到登录页面，不检查登录状态
    return redirect(url_for('admin_login'))

# 仪表板路由 - 使用装饰器保护
@app.route('/admin/dashboard')
@admin_required
def admin_dashboard():
    try:
        total_users = User.query.count()
        total_activities = Activity.query.count()
        pending_activities = Activity.query.filter_by(status='pending').count()
        pending_reports = Report.query.filter_by(status='pending').count()
        recent_activities = Activity.query.order_by(Activity.activity_time.desc()).limit(5).all()
        
        return render_template('dashboard.html', 
                            total_users=total_users,
                            total_activities=total_activities,
                            pending_activities=pending_activities,
                            pending_reports=pending_reports,
                            recent_activities=recent_activities,
                            now=datetime.now().strftime('%Y-%m-%d %H:%M:%S'))
    except Exception as e:
        print(f"仪表板错误: {str(e)}")
        return jsonify({'success': False, 'error': '服务器错误'})

# 其他管理员页面都使用 @admin_required 装饰器
@app.route('/admin/users')
@admin_required
def admin_users():
    users = User.query.order_by(User.id.desc()).all()
    return render_template('users.html', users=users)

@app.route('/admin/activities')
@admin_required
def admin_activities():
    activities = Activity.query.order_by(Activity.activity_time.desc()).all()
    return render_template('activities.html', activities=activities)


# 修改根路由
@app.route('/')
def hello():
    return redirect('/admin')

# 登出路由 - 不需要认证
@app.route('/admin/logout')
def admin_logout():
    session.clear()
    return redirect(url_for('admin_login'))


# 添加一个清理session的路由（用于测试）
@app.route('/admin/clear-session')
def clear_session():
    """清理session（用于测试）"""
    session.clear()
    return jsonify({'success': True, 'message': 'Session已清理'})

# API通用响应函数
def api_response(code=200, message='', data=None):
    response = {'code': code, 'message': message}
    if data is not None:
        response['data'] = data
    return jsonify(response)

def get_request_data():
    if request.is_json:
        return request.get_json()
    return request.form

# ==================== 管理员个人信息API ====================
# 个人信息页面路由
@app.route('/admin/profile')
@admin_required
def admin_profile_page():
    try:
        print("🚀 访问管理员个人信息页面")
        admin_username = session.get('admin_username', 'admin')
        print(f"管理员用户名: {admin_username}")
        
        admin_user = User.query.filter_by(username=admin_username).first()
        if not admin_user:
            print("⚠️ 管理员用户不存在，创建默认管理员")
            admin_user = User(
                username='admin',
                password='admin123',
                nickname='系统管理员',
                department='系统管理部',
                level='advanced'
            )
            db.session.add(admin_user)
            db.session.commit()
            print("✅ 默认管理员创建成功")
        
        admin_info = {
            'username': admin_user.username,
            'nickname': admin_user.nickname or '系统管理员',
            'department': admin_user.department or '系统管理部',
            'skilled_sport': admin_user.skilled_sport or '未设置',
            'level': admin_user.level or 'advanced',
            'total_sport_duration': admin_user.total_sport_duration or 0,
            'total_activities': admin_user.total_activities or 0,
            'created_at': admin_user.created_at.strftime('%Y-%m-%d') if admin_user.created_at else '2024-01-01'
        }
        
        print("✅ 准备渲染管理员个人信息页面")
        return render_template('admin_profile.html', admin_info=admin_info)
        
    except Exception as e:
        print(f"❌ 管理员个人信息页面错误: {str(e)}")
        import traceback
        print(f"详细错误: {traceback.format_exc()}")
        return f"系统错误: {str(e)}", 500




@app.route('/admin/api/profile', methods=['GET'])
@admin_required
def get_admin_profile():
    admin_username = session.get('admin_username', 'admin')
    admin_user = User.query.filter_by(username=admin_username).first()
    
    if not admin_user:
        return jsonify({'success': False, 'error': '用户不存在'})
    
    admin_info = {
        'username': admin_user.username,
        'nickname': admin_user.nickname or '系统管理员',
        'department': admin_user.department or '系统管理部',
        'skilled_sport': admin_user.skilled_sport or '未设置',
        'level': admin_user.level or 'advanced',
        'total_sport_duration': admin_user.total_sport_duration or 0,
        'total_activities': admin_user.total_activities or 0,
        'created_at': admin_user.created_at.strftime('%Y-%m-%d %H:%M:%S') if admin_user.created_at else '2024-01-01',
        'last_login': datetime.now().strftime('%Y-%m-%d %H:%M:%S')
    }
    return jsonify({'success': True, 'data': admin_info})

@app.route('/admin/api/profile', methods=['PUT'])
@admin_required
def update_admin_profile():
    try:
        data = request.get_json()
        admin_username = session.get('admin_username', 'admin')
        admin_user = User.query.filter_by(username=admin_username).first()
        
        if not admin_user:
            return jsonify({'success': False, 'error': '用户不存在'})
        
        updated_fields = []
        
        if 'nickname' in data and data['nickname']:
            admin_user.nickname = data['nickname']
            updated_fields.append('昵称')
        
        if 'department' in data:
            admin_user.department = data['department']
            updated_fields.append('部门')
        
        if 'skilled_sport' in data:
            admin_user.skilled_sport = data['skilled_sport']
            updated_fields.append('擅长运动')
        
        if 'level' in data:
            admin_user.level = data['level']
            updated_fields.append('水平等级')
        
        db.session.commit()
        
        return jsonify({
            'success': True, 
            'message': f'个人信息更新成功，更新了{len(updated_fields)}个字段',
            'updated_fields': updated_fields
        })
    except Exception as e:
        db.session.rollback()
        return jsonify({'success': False, 'error': str(e)})

@app.route('/admin/api/change-password', methods=['POST'])
@admin_required
def change_admin_password():
    try:
        data = request.get_json()
        current_password = data.get('current_password')
        new_password = data.get('new_password')
        confirm_password = data.get('confirm_password')
        
        admin_username = session.get('admin_username', 'admin')
        admin_user = User.query.filter_by(username=admin_username).first()
        
        if not admin_user:
            return jsonify({'success': False, 'error': '用户不存在'})
        
        if admin_user.password != current_password:
            return jsonify({'success': False, 'error': '当前密码错误'})
        
        if len(new_password) < 6:
            return jsonify({'success': False, 'error': '新密码长度不能少于6位'})
        
        if new_password != confirm_password:
            return jsonify({'success': False, 'error': '两次输入的密码不一致'})
        
        admin_user.password = new_password
        db.session.commit()
        
        return jsonify({'success': True, 'message': '密码修改成功'})
    except Exception as e:
        db.session.rollback()
        return jsonify({'success': False, 'error': str(e)})

# ==================== 用户认证API ====================
@app.route('/api/register', methods=['POST'])
def register():
    try:
        data = get_request_data()
        username = data.get('username')
        password = data.get('password')
        department = data.get('department')

        if not username or not password:
            return api_response(400, '学号和密码不能为空')

        if User.query.filter_by(username=username).first():
            return api_response(400, '该学号已注册')

        new_user = User(
            username=username,
            password=password,
            department=department,
            nickname=data.get('nickname', f'用户{username}'),
            created_at=datetime.now()
        )
        db.session.add(new_user)
        db.session.commit()

        return api_response(200, '注册成功', {'userId': new_user.id})
    except Exception as e:
        return api_response(500, f'服务器错误: {str(e)}')

@app.route('/api/login', methods=['POST'])
def login():
    try:
        data = get_request_data()
        username = data.get('username')
        password = data.get('password')

        user = User.query.filter_by(username=username, password=password).first()
        if user:
            if user.is_banned:
                return api_response(400, '账号已被封禁')
            session['user_id'] = user.id  # 设置session
            return api_response(200, '登录成功', user.to_dict())
        else:
            return api_response(400, '学号或密码错误')
    except Exception as e:
        return api_response(500, f'服务器错误: {str(e)}')

# ==================== 用户资料API ====================
@app.route('/api/upload/avatar', methods=['POST'])
def upload_avatar():
    """上传用户头像"""
    try:
        print("=== 头像上传请求开始 ===")
        
        # 检查文件是否存在
        if 'file' not in request.files:
            print("❌ 没有收到文件")
            return jsonify({
                'code': 400,
                'message': '没有选择文件',
                'data': None
            }), 400
        
        file = request.files['file']
        user_id = request.form.get('user_id')
        
        print(f"📁 文件信息: filename={file.filename}, user_id={user_id}")
        
        # 检查文件名
        if file.filename == '':
            print("❌ 文件名为空")
            return jsonify({
                'code': 400,
                'message': '没有选择文件',
                'data': None
            }), 400        
        # 检查用户ID
        if not user_id:
            print("❌ 用户ID为空")
            return jsonify({
                'code': 400,
                'message': '用户ID不能为空',
                'data': None
            }), 400
        
        # 验证文件类型
        if not allowed_file(file.filename):
            print(f"❌ 不支持的文件类型: {file.filename}")
            return jsonify({
                'code': 400,
                'message': '不支持的文件类型，仅支持png、jpg、jpeg、gif',
                'data': None
            }), 400
        
        # 检查用户是否存在
        user = User.query.get(user_id)
        if not user:
            print(f"❌ 用户不存在: {user_id}")
            return jsonify({
                'code': 404,
                'message': '用户不存在',
                'data': None
            }), 404
        
        # 生成唯一文件名
        import uuid
        file_ext = file.filename.rsplit('.', 1)[1].lower()
        filename = f"avatar_{user_id}_{uuid.uuid4().hex}.{file_ext}"
        
        # 完整的文件保存路径
        save_path = os.path.join(app.config['AVATAR_FOLDER'], filename)
        
        print(f"💾 保存路径: {save_path}")
        
        # 保存文件
        file.save(save_path)
        
        # 生成访问URL - 使用相对路径
        avatar_url = f"/avatars/{filename}"
        
        print(f"✅ 文件保存成功，URL: {avatar_url}")
        
        # 更新用户头像字段
        user.avatar = avatar_url
        db.session.commit()
        
        print(f"✅ 用户头像更新成功: {user_id} -> {avatar_url}")
        
        return jsonify({
            'code': 200,
            'message': '头像上传成功',
            'data': {
                'avatar_url': avatar_url,
                'full_url': f"http://{request.host}{avatar_url}"  # 提供完整URL供前端使用
            }
        })
        
    except Exception as e:
        db.session.rollback()
        print(f"❌ 头像上传失败: {str(e)}")
        import traceback
        print(f"详细错误: {traceback.format_exc()}")
        
        return jsonify({
            'code': 500,
            'message': f'上传失败: {str(e)}',
            'data': None
        }), 500
@app.route('/api/users/<int:user_id>/avatar', methods=['GET'])
def get_user_avatar(user_id):
    """获取用户头像URL"""
    try:
        user = User.query.get(user_id)
        if not user:
            return jsonify({
                'code': 404,
                'message': '用户不存在',
                'data': None
            }), 404
        
        avatar_url = user.avatar or '/images/default-avatar.png'
        
        # 如果是相对路径，转换为完整URL
        if avatar_url.startswith('/'):
            full_url = f"http://{request.host}{avatar_url}"
        else:
            full_url = avatar_url
        
        return jsonify({
            'code': 200,
            'message': '获取成功',
            'data': {
                'avatar_url': avatar_url,
                'full_url': full_url
            }
        })
        
    except Exception as e:
        return jsonify({
            'code': 500,
            'message': f'获取失败: {str(e)}',
            'data': None
        }), 500

@app.route('/api/user/change-password', methods=['POST'])
def change_password():
    """修改用户密码"""
    try:
        data = request.get_json()
        user_id = data.get('user_id')
        old_password = data.get('old_password')
        new_password = data.get('new_password')
        
        print(f"=== 修改密码请求 ===")
        print(f"用户ID: {user_id}")
        
        if not user_id or not old_password or not new_password:
            return jsonify({
                'code': 400,
                'message': '参数不完整'
            }), 400
        
        # 验证新密码长度
        if len(new_password) < 6 or len(new_password) > 20:
            return jsonify({
                'code': 400,
                'message': '密码长度应为6-20位'
            }), 400
        
        user = User.query.get(user_id)
        if not user:
            return jsonify({
                'code': 404,
                'message': '用户不存在'
            }), 404
        
        # 验证旧密码（由于您使用明文存储，直接比较）
        if user.password != old_password:
            return jsonify({
                'code': 400,
                'message': '当前密码错误'
            }), 400
        
        # 更新密码
        user.password = new_password
        db.session.commit()
        
        print(f"✅ 密码修改成功: {user.username}")
        
        return jsonify({
            'code': 200,
            'message': '密码修改成功'
        })
        
    except Exception as e:
        db.session.rollback()
        print(f"❌ 密码修改失败: {str(e)}")
        return jsonify({
            'code': 500,
            'message': f'密码修改失败: {str(e)}'
        }), 500

@app.route('/api/user/profile', methods=['PUT'])
def update_profile():
    try:
        data = request.get_json()
        user_id = data.get('user_id')
        
        print(f"=== 更新用户资料请求 ===")
        print(f"用户ID: {user_id}")
        print(f"请求数据: {data}")
        
        if not user_id:
            return jsonify({'code': 400, 'message': '用户ID不能为空'})
        
        user = User.query.get(user_id)
        if not user:
            return jsonify({'code': 404, 'message': '用户不存在'})
        
        update_fields = ['nickname', 'avatar', 'skilled_sport', 'level', 'department']
        for field in update_fields:
            if field in data:
                # 如果是头像字段，确保URL格式正确
                if field == 'avatar' and data[field]:
                    avatar_url = data[field]
                    # 如果是临时路径，不保存
                    if avatar_url.startswith('tmp/') or avatar_url.startswith('http://tmp/'):
                        print("⚠️ 跳过临时头像URL")
                        continue
                    # 如果是完整URL，提取相对路径
                    elif avatar_url.startswith('http'):
                        # 提取相对路径部分
                        from urllib.parse import urlparse
                        parsed = urlparse(avatar_url)
                        avatar_url = parsed.path
                
                setattr(user, field, data[field])
                print(f"更新字段 {field}: {data[field]}")
        
        db.session.commit()
        
        # 返回更新后的用户信息
        updated_user = user.to_dict()
        
        return jsonify({
            'code': 200, 
            'message': '资料更新成功', 
            'data': updated_user
        })
        
    except Exception as e:
        db.session.rollback()
        print(f"更新用户资料错误: {str(e)}")
        return jsonify({'code': 500, 'message': f'服务器错误: {str(e)}'})
    

@app.route('/admin/user-detail')
@admin_required
def admin_user_detail():
    user_id = request.args.get('user_id')
    
    if not user_id:
        return redirect(url_for('admin_users'))
    
    user = User.query.get(user_id)
    if not user:
        return redirect(url_for('admin_users'))
    
    sport_records = SportRecord.query.filter_by(user_id=user_id).all()
    total_duration = sum(record.duration for record in sport_records)
    
    created_activities = Activity.query.filter_by(creator_id=user_id).all()
    
    participated_activities = ActivityParticipant.query.filter_by(
        user_id=user_id, status='joined'
    ).all()
    
    user_info = {
        'id': user.id,
        'username': user.username,
        'nickname': user.nickname,
        'department': user.department,
        'skilled_sport': user.skilled_sport,
        'level': user.level,
        'total_sport_duration': total_duration,
        'total_activities': len(participated_activities),
        'created_activities_count': len(created_activities),
        'created_at': user.created_at.strftime('%Y-%m-%d') if user.created_at else '未知',
        'is_banned': user.is_banned
    }
    
    return render_template('user_detail.html', user_info=user_info)

@app.route('/admin/api/user/<int:user_id>')
@admin_required
def get_user_detail_api(user_id):
    try:
        user = User.query.get(user_id)
        if not user:
            return jsonify({'success': False, 'error': '用户不存在'})
        
        sport_records = SportRecord.query.filter_by(user_id=user_id).all()
        total_duration = sum(record.duration for record in sport_records) if sport_records else 0
        
        participated_activities = ActivityParticipant.query.filter_by(
            user_id=user_id, status='joined'
        ).count()
        
        user_data = {
            'id': user.id,
            'username': user.username,
            'nickname': user.nickname,
            'department': user.department,
            'skilled_sport': user.skilled_sport,
            'level': user.level,
            'total_sport_duration': total_duration,
            'total_activities': participated_activities,
            'created_at': user.created_at.strftime('%Y-%m-%d %H:%M:%S') if user.created_at else '未知',
            'is_banned': user.is_banned,
            'avatar': user.avatar
        }
        
        return jsonify({'success': True, 'data': user_data})
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)})

@app.route('/admin/api/users/batch-import', methods=['POST'])
@admin_required
def batch_import_users():
    """批量导入用户"""
    try:
        print("=== 批量导入用户请求开始 ===")
        
        # 检查文件是否存在
        if 'file' not in request.files:
            print("❌ 没有收到文件")
            return jsonify({
                'success': False,
                'error': '没有选择文件'
            }), 400
        
        file = request.files['file']
        
        # 检查文件名
        if file.filename == '':
            print("❌ 文件名为空")
            return jsonify({
                'success': False,
                'error': '没有选择文件'
            }), 400
        
        # 检查文件类型
        if not file.filename.endswith(('.xlsx', '.xls')):
            print(f"❌ 不支持的文件类型: {file.filename}")
            return jsonify({
                'success': False,
                'error': '只支持Excel文件(.xlsx, .xls)'
            }), 400
        
        # 读取Excel文件
        try:
            df = pd.read_excel(file)
            print(f"✅ Excel文件读取成功，共 {len(df)} 行数据")
            print(f"列名: {df.columns.tolist()}")
        except Exception as e:
            print(f"❌ Excel文件读取失败: {str(e)}")
            return jsonify({
                'success': False,
                'error': f'Excel文件读取失败: {str(e)}'
            }), 400
        
        # 检查必要的列
        required_columns = ['username', 'nickname', 'department']
        missing_columns = [col for col in required_columns if col not in df.columns]
        if missing_columns:
            print(f"❌ 缺少必要列: {missing_columns}")
            return jsonify({
                'success': False,
                'error': f'Excel文件缺少必要列: {", ".join(missing_columns)}'
            }), 400
        
        # 处理数据
        results = {
            'total': len(df),
            'success': 0,
            'failed': 0,
            'errors': []
        }
        
        for index, row in df.iterrows():
            try:
                # 获取数据（严格按照数据库字段）
                username = str(row['username']).strip()
                nickname = str(row['nickname']).strip()
                department = str(row['department']).strip()
                
                # 可选字段处理 - 兼容多种拼写错误
                skilled_sport = None
                if 'skilled_sport' in df.columns and pd.notna(row['skilled_sport']):
                    skilled_sport = str(row['skilled_sport']).strip()
                elif 'killed_spot' in df.columns and pd.notna(row['killed_spot']):  # 兼容拼写错误
                    skilled_sport = str(row['killed_spot']).strip()
                    print(f"⚠️ 检测到拼写错误列名 'killed_spot'，已自动处理为 'skilled_sport'")
                elif 'killed_spor' in df.columns and pd.notna(row['killed_spor']):  # 兼容其他拼写错误
                    skilled_sport = str(row['killed_spor']).strip()
                    print(f"⚠️ 检测到拼写错误列名 'killed_spor'，已自动处理为 'skilled_sport'")
                
                # 水平等级处理，映射到数据库的枚举值
                level_raw = str(row['level']).strip() if 'level' in df.columns and pd.notna(row['level']) else 'beginner'
                level_map = {
                    '初级': 'beginner',
                    '中级': 'intermediate', 
                    '高级': 'advanced',
                    'beginner': 'beginner',
                    'intermediate': 'intermediate',
                    'advanced': 'advanced'
                }
                level = level_map.get(level_raw, 'beginner')
                
                # 验证数据
                if not username:
                    raise ValueError("学号/工号(username)不能为空")
                
                if not nickname:
                    raise ValueError("昵称(nickname)不能为空")
                
                if not department:
                    raise ValueError("院系(department)不能为空")
                
                # 检查用户名是否已存在
                existing_user = User.query.filter_by(username=username).first()
                if existing_user:
                    raise ValueError(f"学号/工号 {username} 已存在")
                
                # 直接存储明文密码 '123456'
                new_user = User(
                    username=username,
                    password='123456',  # 直接存储明文密码
                    nickname=nickname,
                    avatar=None,
                    skilled_sport=skilled_sport,
                    level=level,
                    department=department,
                    total_sport_duration=0,
                    total_activities=0,
                    is_banned=0
                )
                
                db.session.add(new_user)
                db.session.commit()
                
                results['success'] += 1
                print(f"✅ 用户创建成功: {username} - {nickname}")
                
            except Exception as e:
                db.session.rollback()
                error_msg = f"第{index + 2}行数据错误: {str(e)}"
                results['errors'].append(error_msg)
                results['failed'] += 1
                print(f"❌ {error_msg}")
        
        print(f"=== 批量导入完成 ===")
        print(f"总计: {results['total']}, 成功: {results['success']}, 失败: {results['failed']}")
        
        return jsonify({
            'success': True,
            'message': f'批量导入完成: 成功 {results["success"]} 个，失败 {results["failed"]} 个',
            'data': results
        })
        
    except Exception as e:
        db.session.rollback()
        print(f"❌ 批量导入失败: {str(e)}")
        import traceback
        print(f"详细错误: {traceback.format_exc()}")
        
        return jsonify({
            'success': False,
            'error': f'批量导入失败: {str(e)}'
        }), 500

@app.route('/admin/api/users/delete', methods=['POST'])
@admin_required
def delete_users():
    """删除用户 - 简化版本，只处理已知的外键表"""
    try:
        data = request.get_json()
        user_ids = data.get('user_ids', [])
        
        print(f"=== 删除用户请求开始 ===")
        print(f"要删除的用户ID: {user_ids}")
        
        if not user_ids:
            return jsonify({
                'success': False,
                'error': '请选择要删除的用户'
            }), 400
        
        if not isinstance(user_ids, list):
            user_ids = [user_ids]
        
        results = {
            'total': len(user_ids),
            'success': 0,
            'failed': 0,
            'errors': []
        }
        
        for user_id in user_ids:
            try:
                user = User.query.get(user_id)
                if not user:
                    raise ValueError(f"用户ID {user_id} 不存在")
                
                if user.username == 'admin':
                    raise ValueError("不能删除管理员账户")
                
                print(f"开始删除用户 {user_id} - {user.username}")
                
                # 使用原始SQL删除相关记录，避免ORM的外键约束
                from sqlalchemy import text
                
                # 删除运动记录
                db.session.execute(text("DELETE FROM sport_records WHERE user_id = :user_id"), {"user_id": user_id})
                print("✅ 运动记录删除成功")
                
                # 删除活动参与记录
                db.session.execute(text("DELETE FROM activity_participants WHERE user_id = :user_id"), {"user_id": user_id})
                print("✅ 活动参与记录删除成功")
                
                # 删除用户创建的活动（如果需要）
                # db.session.execute(text("DELETE FROM activities WHERE creator_id = :user_id"), {"user_id": user_id})
                
                # 最后删除用户
                db.session.execute(text("DELETE FROM users WHERE id = :user_id"), {"user_id": user_id})
                db.session.commit()
                
                results['success'] += 1
                print(f"✅ 用户删除成功: {user_id} - {user.username}")
                
            except Exception as e:
                db.session.rollback()
                error_msg = f"用户ID {user_id} 删除失败: {str(e)}"
                results['errors'].append(error_msg)
                results['failed'] += 1
                print(f"❌ {error_msg}")
                import traceback
                print(f"详细错误: {traceback.format_exc()}")
        
        print(f"=== 删除完成 ===")
        print(f"总计: {results['total']}, 成功: {results['success']}, 失败: {results['failed']}")
        
        return jsonify({
            'success': True,
            'message': f'删除完成: 成功 {results["success"]} 个，失败 {results["failed"]} 个',
            'data': results
        })
        
    except Exception as e:
        db.session.rollback()
        print(f"❌ 删除用户失败: {str(e)}")
        import traceback
        print(f"详细错误: {traceback.format_exc()}")
        
        return jsonify({
            'success': False,
            'error': f'删除失败: {str(e)}'
        }), 500

# ==================== 单个用户添加API ====================
@app.route('/admin/api/users/add', methods=['POST'])
@admin_required
def add_single_user():
    """添加单个用户"""
    try:
        data = request.get_json()
        
        print(f"=== 添加单个用户请求 ===")
        print(f"请求数据: {data}")
        
        # 验证必需字段
        required_fields = ['username', 'nickname', 'department']
        missing_fields = [field for field in required_fields if not data.get(field)]
        
        if missing_fields:
            return jsonify({
                'success': False,
                'error': f'缺少必要字段: {", ".join(missing_fields)}'
            }), 400
        
        username = data['username'].strip()
        nickname = data['nickname'].strip()
        department = data['department'].strip()
        skilled_sport = data.get('skilled_sport', '').strip() or None
        level = data.get('level', 'beginner').strip()
        is_admin = data.get('is_admin', False)  # 获取用户类型，默认为普通用户
        
        # 验证数据
        if not username:
            return jsonify({
                'success': False,
                'error': '学号/工号不能为空'
            }), 400
        
        if not nickname:
            return jsonify({
                'success': False,
                'error': '昵称不能为空'
            }), 400
        
        if not department:
            return jsonify({
                'success': False,
                'error': '院系不能为空'
            }), 400
        
        # 检查用户名是否已存在
        existing_user = User.query.filter_by(username=username).first()
        if existing_user:
            return jsonify({
                'success': False,
                'error': f'学号/工号 {username} 已存在'
            }), 400
        
        # 水平等级映射
        level_map = {
            '初级': 'beginner',
            '中级': 'intermediate', 
            '高级': 'advanced',
            'beginner': 'beginner',
            'intermediate': 'intermediate',
            'advanced': 'advanced'
        }
        level = level_map.get(level, 'beginner')
        
        # 创建用户 - 现在支持 is_admin 字段
        new_user = User(
            username=username,
            password='123456',  # 明文密码
            nickname=nickname,
            avatar=None,
            skilled_sport=skilled_sport,
            level=level,
            department=department,
            total_sport_duration=0,
            total_activities=0,
            is_banned=0,
            is_admin=1 if is_admin else 0  # 设置管理员权限
        )
        
        db.session.add(new_user)
        db.session.commit()
        
        user_type = "管理员" if is_admin else "普通用户"
        print(f"✅ 单个用户添加成功: {username} - {nickname} ({user_type})")
        
        return jsonify({
            'success': True,
            'message': f'{user_type}添加成功',
            'data': {
                'id': new_user.id,
                'username': new_user.username,
                'nickname': new_user.nickname,
                'department': new_user.department,
                'is_admin': new_user.is_admin
            }
        })
        
    except Exception as e:
        db.session.rollback()
        print(f"❌ 添加用户失败: {str(e)}")
        import traceback
        print(f"详细错误: {traceback.format_exc()}")
        
        return jsonify({
            'success': False,
            'error': f'添加失败: {str(e)}'
        }), 500

# ==================== 设置用户为管理员 ====================
@app.route('/admin/api/users/<int:user_id>/set-admin', methods=['POST'])
@admin_required
def set_user_as_admin(user_id):
    """设置用户为管理员"""
    try:
        user = User.query.get(user_id)
        if not user:
            return jsonify({
                'success': False,
                'error': '用户不存在'
            }), 404
        
        user.is_admin = 1
        db.session.commit()
        
        print(f"✅ 用户设置为管理员: {user.username} - {user.nickname}")
        
        return jsonify({
            'success': True,
            'message': '用户已设为管理员'
        })
        
    except Exception as e:
        db.session.rollback()
        print(f"❌ 设置管理员失败: {str(e)}")
        return jsonify({
            'success': False,
            'error': f'设置失败: {str(e)}'
        }), 500

# ==================== 设置管理员为普通用户 ====================
@app.route('/admin/api/users/<int:user_id>/set-user', methods=['POST'])
@admin_required
def set_admin_as_user(user_id):
    """设置管理员为普通用户"""
    try:
        user = User.query.get(user_id)
        if not user:
            return jsonify({
                'success': False,
                'error': '用户不存在'
            }), 404
        
        # 防止删除当前登录的管理员自己
        current_admin_username = session.get('admin_username')
        if user.username == current_admin_username:
            return jsonify({
                'success': False,
                'error': '不能修改自己的管理员权限'
            }), 400
        
        user.is_admin = 0
        db.session.commit()
        
        print(f"✅ 管理员设为普通用户: {user.username} - {user.nickname}")
        
        return jsonify({
            'success': True,
            'message': '管理员已设为普通用户'
        })
        
    except Exception as e:
        db.session.rollback()
        print(f"❌ 设置普通用户失败: {str(e)}")
        return jsonify({
            'success': False,
            'error': f'设置失败: {str(e)}'
        }), 500


# ==================== 密码重置API ====================
@app.route('/admin/api/users/<int:user_id>/reset-password', methods=['POST'])
@admin_required
def reset_user_password(user_id):
    """重置用户密码"""
    try:
        print(f"=== 重置用户密码请求 ===")
        print(f"用户ID: {user_id}")
        
        user = User.query.get(user_id)
        if not user:
            return jsonify({
                'success': False,
                'error': '用户不存在'
            }), 404
        
        # 重置密码为123456
        user.password = '123456'
        db.session.commit()
        
        print(f"✅ 密码重置成功: {user.username}")
        
        return jsonify({
            'success': True,
            'message': '密码重置成功',
            'data': {
                'username': user.username,
                'nickname': user.nickname
            }
        })
        
    except Exception as e:
        db.session.rollback()
        print(f"❌ 密码重置失败: {str(e)}")
        import traceback
        print(f"详细错误: {traceback.format_exc()}")
        
        return jsonify({
            'success': False,
            'error': f'密码重置失败: {str(e)}'
        }), 500


@app.route('/admin/api/users/download-template', methods=['GET'])
@admin_required
def download_template():
    """下载Excel模板"""
    try:
        # 创建模板数据 - 严格按照数据库字段
        template_data = {
            'username': ['2025001001', '2025001002', '2025001003'],
            'nickname': ['用户1', '用户2', '用户3'],
            'department': ['信息技术学院', '管理学院', '经济学院'],
            'skilled_sport': ['篮球', '足球', '游泳'],
            'level': ['初级', '中级', '高级']
        }
        
        df = pd.DataFrame(template_data)
        
        # 创建Excel文件
        output = io.BytesIO()
        with pd.ExcelWriter(output, engine='openpyxl') as writer:
            df.to_excel(writer, sheet_name='用户模板', index=False)
            
            # 获取工作表
            worksheet = writer.sheets['用户模板']
            
            # 调整列宽
            worksheet.column_dimensions['A'].width = 15  # username
            worksheet.column_dimensions['B'].width = 12  # nickname
            worksheet.column_dimensions['C'].width = 18  # department
            worksheet.column_dimensions['D'].width = 12  # skilled_sport
            worksheet.column_dimensions['E'].width = 10  # level
            
            # 添加说明行
            worksheet.insert_rows(1)
            worksheet.merge_cells('A1:E1')
            worksheet['A1'] = '用户批量导入模板 - 请勿修改列名，username、nickname、department为必填字段'
            worksheet['A1'].alignment = Alignment(horizontal='center')
            worksheet['A1'].font = Font(bold=True, color="FF0000")
            
            # 设置字段说明
            field_descriptions = {
                'A3': 'username: 学号/工号（必填，唯一）',
                'B3': 'nickname: 昵称（必填）', 
                'C3': 'department: 院系（必填）',
                'D3': 'skilled_sport: 擅长运动（可选）',
                'E3': 'level: 水平等级（可选：初级/中级/高级）'
            }
            
            for cell, description in field_descriptions.items():
                worksheet[cell] = description
                worksheet[cell].font = Font(color="666666", italic=True)
        
        output.seek(0)
        
        return send_file(
            output,
            mimetype='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            as_attachment=True,
            download_name='用户批量导入模板.xlsx'
        )
        
    except Exception as e:
        print(f"❌ 模板下载失败: {str(e)}")
        return jsonify({
            'success': False,
            'error': f'模板下载失败: {str(e)}'
        }), 500

# ==================== 活动管理API ====================
@app.route('/api/activities', methods=['GET'])
def get_activities():
    try:
        sport_type = request.args.get('sport_type')
        level = request.args.get('level')
        location = request.args.get('location')
        date_filter = request.args.get('date')
        creator_id = request.args.get('creator_id')
        
        if creator_id:
            query = Activity.query.filter(Activity.creator_id == creator_id)
        else:
            query = Activity.query.filter(Activity.status == 'approved')
        
        if sport_type:
            query = query.filter(Activity.sport_type == sport_type)
        if location:
            query = query.filter(Activity.location.contains(location))
        if date_filter:
            query = query.filter(func.date(Activity.activity_time) == date_filter)
        
        activities = query.order_by(Activity.activity_time.asc()).all()
        
        if level and not creator_id:
            filtered_activities = []
            for activity in activities:
                creator_level = User.query.get(activity.creator_id).level
                if creator_level == level:
                    filtered_activities.append(activity)
            activities = filtered_activities
        
        activity_list = []
        for act in activities:
            activity_data = act.to_dict()
            activity_data['current_participants'] = ActivityParticipant.query.filter_by(
                activity_id=act.id, status='joined'
            ).count()
            activity_list.append(activity_data)
            
        return api_response(200, data=activity_list)
    except Exception as e:
        return api_response(500, f'服务器错误: {str(e)}')

def create_match_notifications(activity_id, sport_type, creator_id):
    raise NotImplementedError

@app.route('/api/activity', methods=['POST'])
def create_activity():
    try:
        data = get_request_data()
        required_fields = ['sport_type', 'title', 'activity_time', 'location', 'max_participants', 'creator_id']
        
        for field in required_fields:
            if field not in data:
                return api_response(400, f'缺少必要字段: {field}')
        
        activity_time = datetime.fromisoformat(data['activity_time'].replace('Z', '+00:00'))
        
        new_activity = Activity(
            sport_type=data['sport_type'],
            title=data['title'],
            activity_time=activity_time,
            location=data['location'],
            max_participants=data['max_participants'],
            description=data.get('description', ''),
            status='pending',
            creator_id=data['creator_id']
        )
        db.session.add(new_activity)
        db.session.commit()
        
        return api_response(200, '活动创建成功，等待审核', {'activityId': new_activity.id})
    except Exception as e:
        return api_response(500, f'服务器错误: {str(e)}')

@app.route('/api/activities/<int:activity_id>', methods=['PUT'])
def update_activity(activity_id):
    try:
        activity = Activity.query.get(activity_id)
        if not activity:
            return api_response(404, '活动不存在')
        
        data = get_request_data()
        update_fields = ['title', 'sport_type', 'activity_time', 'location', 'max_participants', 'description']
        
        for field in update_fields:
            if field in data:
                if field == 'activity_time':
                    activity.activity_time = datetime.fromisoformat(data['activity_time'].replace('Z', '+00:00'))
                else:
                    setattr(activity, field, data[field])
        
        activity.status = 'pending'
        db.session.commit()
        
        return api_response(200, '活动更新成功，等待重新审核')
    except Exception as e:
        return api_response(500, f'服务器错误: {str(e)}')

@app.route('/api/activities/<int:activity_id>', methods=['GET'])
def get_activity_detail(activity_id):
    try:
        activity = Activity.query.get(activity_id)
        if not activity:
            return api_response(404, '活动不存在')
        
        activity_data = activity.to_dict()
        
        activity_data['current_participants'] = ActivityParticipant.query.filter_by(
            activity_id=activity_id, status='joined'
        ).count()
        
        creator = User.query.get(activity.creator_id)
        if creator:
            activity_data['creator_info'] = {
                'id': creator.id,
                'nickname': creator.nickname,
                'level': creator.level,
                'skilled_sport': creator.skilled_sport
            }
        
        participants = ActivityParticipant.query.filter_by(
            activity_id=activity_id, status='joined'
        ).all()
        activity_data['participants'] = []
        for participant in participants:
            user = User.query.get(participant.user_id)
            if user:
                activity_data['participants'].append({
                    'id': user.id,
                    'nickname': user.nickname,
                    'level': user.level,
                    'department': user.department
                })
        
        return api_response(200, data=activity_data)
    except Exception as e:
        return api_response(500, f'服务器错误: {str(e)}')

@app.route('/admin/api/fix-user-stats', methods=['POST'])
@admin_required
def fix_all_user_stats():
    try:
        users = User.query.all()
        fixed_count = 0
        
        for user in users:
            actual_activity_count = ActivityParticipant.query.filter_by(
                user_id=user.id, 
                status='joined'
            ).count()
            
            total_duration = db.session.query(db.func.sum(SportRecord.duration)).filter(
                SportRecord.user_id == user.id
            ).scalar() or 0
            
            if (user.total_activities != actual_activity_count or 
                user.total_sport_duration != total_duration):
                
                user.total_activities = actual_activity_count
                user.total_sport_duration = total_duration
                fixed_count += 1
                print(f"🔧 修复用户 {user.id} 统计: 活动次数 {user.total_activities} -> {actual_activity_count}, 时长 {user.total_sport_duration} -> {total_duration}")
        
        db.session.commit()
        
        return jsonify({
            'success': True, 
            'message': f'成功修复 {fixed_count} 个用户的统计数据',
            'fixed_count': fixed_count
        })
        
    except Exception as e:
        db.session.rollback()
        return jsonify({'success': False, 'error': str(e)})

# 修复：删除重复的reject_activity函数，保留一个
@app.route('/admin/api/activities/<int:activity_id>/reject', methods=['POST'])
@admin_required
def reject_activity_admin(activity_id):
    try:
        activity = Activity.query.get(activity_id)
        if activity:
            activity.status = 'rejected'
            db.session.commit()
            return jsonify({'success': True})
        return jsonify({'success': False, 'error': '活动不存在'})
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)})

@app.route('/admin/api/activities')
@admin_required
def get_all_activities_admin():
    try:
        activities = Activity.query.order_by(Activity.created_at.desc()).all()
        
        activities_list = []
        for activity in activities:
            activity_data = activity.to_dict()
            creator = User.query.get(activity.creator_id)
            if creator:
                activity_data['creator_info'] = {
                    'id': creator.id,
                    'username': creator.username,
                    'nickname': creator.nickname,
                    'department': creator.department
                }
            activity_data['current_participants'] = ActivityParticipant.query.filter_by(
                activity_id=activity.id, status='joined'
            ).count()
            activities_list.append(activity_data)
        
        return jsonify({'success': True, 'data': activities_list})
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)})
    
#活动提醒
#活动提醒
def create_match_notifications(activity_id, sport_type, creator_id):
    """为擅长该运动的用户创建匹配提醒"""
    try:
        # 首先检查活动是否已审核通过
        activity = Activity.query.get(activity_id)
        if not activity:
            print(f"活动 {activity_id} 不存在")
            return
        
        # 只有审核通过的活动才创建提醒
        if activity.status != 'approved':
            print(f"活动 {activity_id} 状态为 {activity.status}，不创建提醒")
            return
        
        # 查找擅长该运动且不是活动创建者的用户
        matched_users = User.query.filter(
            User.skilled_sport.ilike(f'%{sport_type}%'),
            User.id != creator_id,  # 排除活动创建者自己
            User.is_banned == False
        ).all()
        
        print(f"为运动 '{sport_type}' 找到 {len(matched_users)} 个匹配用户")
        
        for user in matched_users:
            # 检查是否已经存在相同的提醒（避免重复）
            existing_notification = ActivityMatchNotification.query.filter_by(
                user_id=user.id,
                activity_id=activity_id,
                is_read=False
            ).first()
            
            if not existing_notification:
                notification = ActivityMatchNotification(
                    user_id=user.id,
                    activity_id=activity_id,
                    sport_type=sport_type,
                    is_read=False,
                    notified=False
                )
                db.session.add(notification)
                print(f"为用户 {user.nickname} 创建 {sport_type} 活动匹配提醒")
        
        db.session.commit()
        print(f"成功为 {len(matched_users)} 个用户创建活动匹配提醒")
        
    except Exception as e:
        db.session.rollback()
        print(f"创建匹配提醒失败: {str(e)}")
@app.route('/api/notifications/match', methods=['GET'])
def get_match_notifications():
    """获取用户的匹配活动提醒"""
    try:
        user_id = request.args.get('user_id')
        
        if not user_id:
            return jsonify({
                'code': 400,
                'message': '用户ID不能为空',
                'data': None
            })
        
        # 获取未读的匹配提醒，并且关联的活动必须是已审核通过的
        notifications = ActivityMatchNotification.query\
            .join(Activity)\
            .filter(
                ActivityMatchNotification.user_id == user_id,
                ActivityMatchNotification.is_read == False,
                Activity.status == 'approved'  # 确保活动是已审核状态
            )\
            .order_by(ActivityMatchNotification.created_at.desc())\
            .all()
        
        notifications_data = []
        for notification in notifications:
            notification_data = notification.to_dict()
            notifications_data.append(notification_data)
        
        return jsonify({
            'code': 200,
            'message': '获取成功',
            'data': {
                'notifications': notifications_data,
                'unread_count': len(notifications_data)
            }
        })
        
    except Exception as e:
        return jsonify({
            'code': 500,
            'message': f'服务器错误: {str(e)}',
            'data': None
        })


@app.route('/api/notifications/match/latest', methods=['GET'])
def get_latest_match_notification():
    """获取最新的匹配提醒（用于登录弹窗）"""
    try:
        user_id = request.args.get('user_id')
        
        if not user_id:
            return jsonify({
                'code': 400,
                'message': '用户ID不能为空',
                'data': None
            })
        
        # 获取最新的未读匹配提醒，并且关联的活动必须是已审核通过的
        latest_notification = ActivityMatchNotification.query\
            .join(Activity)\
            .filter(
                ActivityMatchNotification.user_id == user_id,
                ActivityMatchNotification.is_read == False,
                Activity.status == 'approved'  # 确保活动是已审核状态
            )\
            .order_by(ActivityMatchNotification.created_at.desc())\
            .first()
        
        if latest_notification:
            notification_data = latest_notification.to_dict()
            
            # 标记为已通知（但不标记为已读，用户点击后才标记为已读）
            latest_notification.notified = True
            db.session.commit()
            
            return jsonify({
                'code': 200,
                'message': '获取成功',
                'data': {
                    'has_notification': True,
                    'notification': notification_data
                }
            })
        else:
            return jsonify({
                'code': 200,
                'message': '没有新提醒',
                'data': {
                    'has_notification': False,
                    'notification': None
                }
            })
        
    except Exception as e:
        return jsonify({
            'code': 500,
            'message': f'服务器错误: {str(e)}',
            'data': None
        })
@app.route('/admin/api/notifications/cleanup', methods=['POST'])
@admin_required
def cleanup_notifications():
    """清理无效的提醒（比如活动被删除或拒绝的）"""
    try:
        # 删除关联活动不存在的提醒
        deleted_count = db.session.query(ActivityMatchNotification)\
            .filter(~ActivityMatchNotification.activity_id.in_(
                db.session.query(Activity.id)
            ))\
            .delete(synchronize_session=False)
        
        # 删除关联活动状态不是approved的提醒
        invalid_count = db.session.query(ActivityMatchNotification)\
            .join(Activity)\
            .filter(Activity.status != 'approved')\
            .delete(synchronize_session=False)
        
        db.session.commit()
        
        return jsonify({
            'success': True,
            'message': f'清理完成，删除了 {deleted_count} 个无效提醒和 {invalid_count} 个未审核活动提醒',
            'deleted_count': deleted_count,
            'invalid_count': invalid_count
        })
        
    except Exception as e:
        db.session.rollback()
        return jsonify({'success': False, 'error': str(e)})
    
@app.route('/api/notifications/match/mark-read', methods=['POST'])
def mark_match_notifications_read():
    """标记匹配提醒为已读"""
    try:
        data = request.get_json()
        user_id = data.get('user_id')
        notification_ids = data.get('notification_ids', [])
        
        if not user_id:
            return jsonify({
                'code': 400,
                'message': '用户ID不能为空',
                'data': None
            })
        
        # 如果传入了特定的通知ID，只标记这些通知
        if notification_ids:
            notifications = ActivityMatchNotification.query.filter(
                ActivityMatchNotification.id.in_(notification_ids),
                ActivityMatchNotification.user_id == user_id
            ).all()
        else:
            # 如果没有传入特定ID，标记用户所有未读通知
            notifications = ActivityMatchNotification.query.filter_by(
                user_id=user_id,
                is_read=False
            ).all()
        
        for notification in notifications:
            notification.is_read = True
        
        db.session.commit()
        
        return jsonify({
            'code': 200,
            'message': f'已标记 {len(notifications)} 条提醒为已读',
            'data': None
        })
        
    except Exception as e:
        db.session.rollback()
        return jsonify({
            'code': 500,
            'message': f'服务器错误: {str(e)}',
            'data': None
        })
# ==================== 活动参与API ====================
@app.route('/api/activities/<int:activity_id>/join', methods=['POST'])
def join_activity(activity_id):
    try:
        data = get_request_data()
        user_id = data.get('user_id')
        
        print(f"=== 参加活动调试（主接口）===")
        print(f"用户 {user_id} 尝试参加活动 {activity_id}")
        
        activity = Activity.query.get(activity_id)
        if not activity:
            return api_response(404, '活动不存在')
        
        if activity.status != 'approved':
            return api_response(400, '活动未通过审核，无法参加')
        
        existing = ActivityParticipant.query.filter_by(
            activity_id=activity_id, 
            user_id=user_id
        ).first()
        
        if existing and existing.status == 'joined':
            return api_response(400, '您已参加此活动')
        
        current_participants = ActivityParticipant.query.filter_by(
            activity_id=activity_id, status='joined'
        ).count()
        if current_participants >= activity.max_participants:
            return api_response(400, '活动人数已满')
        
        if existing and existing.status == 'cancelled':
            existing.status = 'joined'
            print("重新激活已取消的记录")
        else:
            new_participant = ActivityParticipant(
                activity_id=activity_id,
                user_id=user_id,
                status='joined'
            )
            db.session.add(new_participant)
            print("创建新的参与记录")
        
        db.session.commit()
        return api_response(200, '报名成功')
        
    except Exception as e:
        db.session.rollback()
        return api_response(500, f'服务器错误: {str(e)}')

@app.route('/api/users/<int:user_id>/refresh-stats', methods=['POST'])
def refresh_user_stats(user_id):
    try:
        user = User.query.get(user_id)
        if not user:
            return api_response(404, '用户不存在')
        
        activity_count = ActivityParticipant.query.filter_by(
            user_id=user_id, 
            status='joined'
        ).count()
        
        total_duration = db.session.query(db.func.sum(SportRecord.duration)).filter(
            SportRecord.user_id == user_id
        ).scalar() or 0
        
        user.total_activities = activity_count
        user.total_sport_duration = total_duration
        
        db.session.commit()
        
        return api_response(200, '统计信息刷新成功', {
            'total_activities': activity_count,
            'total_duration': total_duration
        })
        
    except Exception as e:
        db.session.rollback()
        return api_response(500, f'刷新失败: {str(e)}')

@app.route('/api/activities/<int:activity_id>/leave', methods=['POST'])
def leave_activity(activity_id):
    try:
        data = get_request_data()
        user_id = data.get('user_id')
        
        print(f"=== 退出活动调试 ===")
        print(f"用户 {user_id} 退出活动 {activity_id}")
        
        participant = ActivityParticipant.query.filter_by(
            activity_id=activity_id, 
            user_id=user_id,
            status='joined'
        ).first()
        
        if not participant:
            return api_response(400, '您未参加此活动')
        
        participant.status = 'cancelled'
        
        db.session.commit()
        return api_response(200, '已退出活动')
        
    except Exception as e:
        db.session.rollback()
        return api_response(500, f'服务器错误: {str(e)}')

@app.route('/admin/api/fix-user-activity-count', methods=['POST'])
@admin_required
def fix_user_activity_count_now():
    try:
        users = User.query.all()
        fixed_users = []
        
        for user in users:
            actual_count = ActivityParticipant.query.filter_by(
                user_id=user.id, 
                status='joined'
            ).count()
            
            if user.total_activities != actual_count:
                old_count = user.total_activities
                user.total_activities = actual_count
                fixed_users.append({
                    'user_id': user.id,
                    'username': user.username,
                    'old_count': old_count,
                    'new_count': actual_count
                })
                print(f"🔧 立即修复用户 {user.id}: {old_count} -> {actual_count}")
        
        db.session.commit()
        
        return jsonify({
            'success': True,
            'message': f'立即修复了 {len(fixed_users)} 个用户的活动计数',
            'fixed_users': fixed_users
        })
        
    except Exception as e:
        db.session.rollback()
        return jsonify({'success': False, 'error': str(e)})

@app.route('/debug/user/<int:user_id>/activities')
def debug_user_activities(user_id):
    try:
        all_participations = ActivityParticipant.query.filter_by(user_id=user_id).all()
        user = User.query.get(user_id)
        
        result = {
            'user_id': user_id,
            'user_total_activities': user.total_activities if user else 0,
            'total_participations': len(all_participations),
            'joined_count': 0,
            'cancelled_count': 0,
            'participations': []
        }
        
        for participant in all_participations:
            activity = Activity.query.get(participant.activity_id)
            result['participations'].append({
                'participation_id': participant.id,
                'activity_id': participant.activity_id,
                'activity_title': activity.title if activity else '活动已删除',
                'status': participant.status,
                'joined_at': participant.joined_at.strftime('%Y-%m-%d %H:%M:%S') if participant.joined_at else None
            })
            
            if participant.status == 'joined':
                result['joined_count'] += 1
            elif participant.status == 'cancelled':
                result['cancelled_count'] += 1
        
        return jsonify(result)
    except Exception as e:
        return jsonify({'error': str(e)})

@app.route('/api/users/<int:user_id>/fix-count', methods=['POST', 'GET'])
def fix_user_activity_count(user_id):
    try:
        user = User.query.get(user_id)
        if not user:
            return api_response(404, '用户不存在')
        
        actual_count = ActivityParticipant.query.filter_by(
            user_id=user_id, 
            status='joined'
        ).count()
        
        old_count = user.total_activities
        user.total_activities = actual_count
        
        db.session.commit()
        
        print(f"🔧 修复用户 {user_id} 活动次数: {old_count} -> {actual_count}")
        return api_response(200, f'修复成功: {old_count} -> {actual_count}')
        
    except Exception as e:
        db.session.rollback()
        return api_response(500, f'修复失败: {str(e)}')

@app.route('/api/users/<int:user_id>/joined-activities', methods=['GET'])
def get_user_joined_activities(user_id):
    try:
        page = request.args.get('page', 1, type=int)
        limit = request.args.get('limit', 10, type=int)
        offset = (page - 1) * limit
        
        print(f"=== 获取用户 {user_id} 参加的活动 ===")
        
        participants = ActivityParticipant.query.filter_by(
            user_id=user_id,
            status='joined'
        ).offset(offset).limit(limit).all()
        
        print(f"找到 {len(participants)} 条参与记录")
        
        activity_list = []
        for participant in participants:
            activity = Activity.query.get(participant.activity_id)
            if activity:
                creator = User.query.get(activity.creator_id)
                creator_name = creator.username if creator else '未知'
                
                current_participants = ActivityParticipant.query.filter_by(
                    activity_id=activity.id, 
                    status='joined'
                ).count()
                
                activity_data = {
                    'id': activity.id,
                    'title': activity.title,
                    'sport_type': activity.sport_type,
                    'description': activity.description or '',
                    'location': activity.location or '',
                    'activity_time': activity.activity_time.strftime('%Y-%m-%d %H:%M') if activity.activity_time else '',
                    'max_participants': activity.max_participants,
                    'current_participants': current_participants,
                    'organizer_name': creator_name,
                    'status': activity.status,
                    'statusText': '已通过' if activity.status == 'approved' else '待审核' if activity.status == 'pending' else '未通过'
                }
                activity_list.append(activity_data)
        
        total_count = ActivityParticipant.query.filter_by(
            user_id=user_id,
            status='joined'
        ).count()
        
        response_data = {
            'activities': activity_list,
            'pagination': {
                'page': page,
                'limit': limit,
                'total': total_count,
                'pages': (total_count + limit - 1) // limit
            }
        }
        
        print(f"返回 {len(activity_list)} 个活动")
        return api_response(200, '获取成功', response_data)
        
    except Exception as e:
        print(f"获取用户参加活动失败: {str(e)}")
        return api_response(500, f'获取失败: {str(e)}')

# ==================== 活动讨论区API（添加敏感词检测） ====================

def detect_sensitive_words(content):
    """检测敏感词并返回处理后的内容和检测结果"""
    sensitive_words = SensitiveWord.query.filter_by(is_active=True).all()
    detected_words = []
    processed_content = content
    
    for word_obj in sensitive_words:
        if word_obj.word in content:
            detected_words.append({
                'word': word_obj.word,
                'level': word_obj.level,
                'replacement': word_obj.replacement
            })
            # 根据敏感词级别处理内容
            if word_obj.level == 'block':
                # 阻止发布
                return None, detected_words
            elif word_obj.replacement:
                # 替换为指定内容
                processed_content = processed_content.replace(word_obj.word, word_obj.replacement)
            else:
                # 替换为*
                processed_content = processed_content.replace(word_obj.word, '*' * len(word_obj.word))
    
    return processed_content, detected_words

@app.route('/api/activities/<int:activity_id>/comments', methods=['POST'])
def add_activity_comment(activity_id):
    try:
        data = get_request_data()
        user_id = data.get('user_id')
        content = data.get('content')
        parent_id = data.get('parent_id')
        reply_to_user_id = data.get('reply_to_user_id')
        
        if not content:
            return api_response(400, '评论内容不能为空')
        
        if not content.strip():
            return api_response(400, '评论内容不能为空')
        
        # 敏感词检测 - 关键功能保持不变
        processed_content, detected_words = detect_sensitive_words(content)
        
        if processed_content is None:
            # 包含阻止级别的敏感词
            return api_response(400, '评论内容包含违规内容，无法发布')
        
        # 如果处理后的内容为空，也阻止发布
        if not processed_content.strip():
            return api_response(400, '评论内容无效')
        
        activity = Activity.query.get(activity_id)
        if not activity:
            return api_response(404, '活动不存在')
        
        user = User.query.get(user_id)
        if not user:
            return api_response(404, '用户不存在')
        
        # 处理回复逻辑
        root_id = None
        if parent_id:
            parent_comment = ActivityComment.query.get(parent_id)
            if not parent_comment:
                return api_response(404, '父评论不存在')
            
            if parent_comment.activity_id != activity_id:
                return api_response(400, '评论活动不匹配')
            
            # 设置根评论ID
            root_id = parent_comment.root_id if parent_comment.root_id else parent_comment.id
            
            # 更新父评论的回复计数
            parent_comment.reply_count = ActivityComment.query.filter_by(parent_id=parent_id).count() + 1
            db.session.add(parent_comment)
        
        new_comment = ActivityComment(
            activity_id=activity_id,
            user_id=user_id,
            parent_id=parent_id,
            reply_to_user_id=reply_to_user_id,
            root_id=root_id,
            content=processed_content,  # 使用敏感词处理后的内容
            original_content=content if processed_content != content else None,
            has_sensitive_words=len(detected_words) > 0  # 敏感词标记
        )
        db.session.add(new_comment)
        db.session.commit()
        
        # 构建返回数据
        comment_data = new_comment.to_dict()
        # 保持敏感词检测信息
        comment_data['sensitive_detection'] = {
            'detected_words': detected_words,
            'is_blocked': False
        } if detected_words else None
        
        return api_response(200, '评论成功', comment_data)
        
    except Exception as e:
        db.session.rollback()
        return api_response(500, f'服务器错误: {str(e)}')

# ==================== 普通用户获取活动评论API ====================
@app.route('/api/activities/<int:activity_id>/comments', methods=['GET'])
def get_activity_comments(activity_id):
    """获取活动评论（支持层级结构）"""
    try:
        page = request.args.get('page', 1, type=int)
        per_page = request.args.get('per_page', 20, type=int)
        parent_id = request.args.get('parent_id')
        
        # 验证活动是否存在
        activity = Activity.query.get(activity_id)
        if not activity:
            return api_response(404, '活动不存在')
        
        # 构建查询
        query = ActivityComment.query.filter_by(activity_id=activity_id)
        
        if parent_id:
            # 获取特定评论的回复
            query = query.filter_by(parent_id=parent_id)
        else:
            # 获取顶级评论（没有父评论的）
            query = query.filter_by(parent_id=None)
        
        comments = query.join(User, ActivityComment.user_id == User.id)\
                       .order_by(ActivityComment.created_at.desc())\
                       .paginate(page=page, per_page=per_page, error_out=False)
        
        comments_data = []
        for comment in comments.items:
            comment_data = comment.to_dict()
            
            # 如果是顶级评论，获取前几条回复预览
            if not parent_id and comment.reply_count > 0:
                preview_replies = ActivityComment.query.filter_by(parent_id=comment.id)\
                                                     .join(User, ActivityComment.user_id == User.id)\
                                                     .order_by(ActivityComment.created_at.asc())\
                                                     .limit(2)\
                                                     .all()
                comment_data['preview_replies'] = [reply.to_dict() for reply in preview_replies]
            
            comments_data.append(comment_data)
        
        return api_response(200, '获取评论成功', {
            'comments': comments_data,
            'pagination': {
                'page': page,
                'per_page': per_page,
                'total': comments.total,
                'pages': comments.pages
            }
        })
        
    except Exception as e:
        return api_response(500, f'服务器错误: {str(e)}')

# 新增：获取评论的完整回复链
@app.route('/api/activities/<int:activity_id>/comments/<int:comment_id>/replies', methods=['GET'])
def get_comment_replies(activity_id, comment_id):
    """获取评论的完整回复列表"""
    try:
        page = request.args.get('page', 1, type=int)
        per_page = request.args.get('per_page', 10, type=int)
        
        comment = ActivityComment.query.get(comment_id)
        if not comment or comment.activity_id != activity_id:
            return api_response(404, '评论不存在')
        
        replies = ActivityComment.query.filter_by(parent_id=comment_id)\
                                     .join(User, ActivityComment.user_id == User.id)\
                                     .order_by(ActivityComment.created_at.asc())\
                                     .paginate(page=page, per_page=per_page, error_out=False)
        
        replies_data = [reply.to_dict() for reply in replies.items]
        
        return api_response(200, '获取回复成功', {
            'replies': replies_data,
            'pagination': {
                'page': page,
                'per_page': per_page,
                'total': replies.total,
                'pages': replies.pages
            }
        })
        
    except Exception as e:
        return api_response(500, f'服务器错误: {str(e)}')

# ==================== 普通用户删除评论API ====================
@app.route('/api/activities/<int:activity_id>/comments/<int:comment_id>', methods=['DELETE'])
def delete_activity_comment(activity_id, comment_id):
    """普通用户删除自己的评论"""
    try:
        # 获取当前用户ID（需要从会话或token中获取）
        # 这里假设从请求数据中获取user_id，实际项目中应该从认证信息中获取
        data = get_request_data()
        user_id = data.get('user_id')
        
        if not user_id:
            return api_response(401, '用户未登录')
        
        # 查找评论
        comment = ActivityComment.query.get(comment_id)
        if not comment:
            return api_response(404, '评论不存在')
        
        # 验证评论属于当前活动
        if comment.activity_id != activity_id:
            return api_response(404, '评论不存在')
        
        # 验证用户只能删除自己的评论
        if comment.user_id != user_id:
            return api_response(403, '只能删除自己的评论')
        
        # 删除评论
        db.session.delete(comment)
        db.session.commit()
        
        return api_response(200, '评论删除成功')
        
    except Exception as e:
        db.session.rollback()
        return api_response(500, f'服务器错误: {str(e)}')

# ==================== 管理员评论管理API ====================
@app.route('/admin/comments')
@admin_required
def admin_comments():
    """评论管理页面"""
    return render_template('comments.html')

@app.route('/admin/api/activity-comments', methods=['GET'])
@admin_required
def get_activity_comments_admin():
    """获取活动评论列表（管理端）"""
    try:
        page = request.args.get('page', 1, type=int)
        per_page = request.args.get('per_page', 20, type=int)
        search = request.args.get('search', '')
        activity_id = request.args.get('activity_id')
        has_sensitive = request.args.get('has_sensitive')
        parent_id = request.args.get('parent_id')
        has_parent = request.args.get('has_parent')
        sort = request.args.get('sort', 'newest')
        
        # 构建查询
        query = ActivityComment.query
        
        # 搜索条件
        if search:
            query = query.join(User).join(Activity).filter(
                db.or_(
                    ActivityComment.content.ilike(f'%{search}%'),
                    User.nickname.ilike(f'%{search}%'),
                    Activity.title.ilike(f'%{search}%')
                )
            )
        
        if activity_id:
            query = query.filter(ActivityComment.activity_id == activity_id)
        
        # 关键修复：正确的敏感评论判断逻辑
        if has_sensitive == 'true':
            # 包含敏感词：包括已替换和未替换的
            query = query.filter(
                db.or_(
                    ActivityComment.has_sensitive_words == True,
                    db.and_(
                        ActivityComment.original_content.isnot(None),
                        ActivityComment.original_content != ActivityComment.content
                    )
                )
            )
        elif has_sensitive == 'false':
            # 无敏感词：既没有敏感词标记，也没有被替换过
            query = query.filter(
                db.and_(
                    ActivityComment.has_sensitive_words == False,
                    db.or_(
                        ActivityComment.original_content.is_(None),
                        ActivityComment.original_content == ActivityComment.content
                    )
                )
            )
        
        # 评论类型筛选
        if parent_id == 'null':
            query = query.filter(ActivityComment.parent_id.is_(None))
        elif has_parent == 'true':
            query = query.filter(ActivityComment.parent_id.isnot(None))
        
        # 排序
        if sort == 'oldest':
            query = query.order_by(ActivityComment.created_at.asc())
        else:
            query = query.order_by(ActivityComment.created_at.desc())
        
        # 分页
        pagination = query.paginate(
            page=page, per_page=per_page, error_out=False
        )
        
        # 关键修复：正确的统计逻辑 - 重新查询确保准确性
        from sqlalchemy import or_, and_
        
        # 总评论数
        total_comments = ActivityComment.query.count()
        
        # 敏感评论统计：包括所有类型的敏感评论
        sensitive_comments_count = ActivityComment.query.filter(
            or_(
                ActivityComment.has_sensitive_words == True,  # 标记为敏感词的
                and_(
                    ActivityComment.original_content.isnot(None),  # 有原始内容
                    ActivityComment.original_content != ActivityComment.content  # 且被修改过
                )
            )
        ).count()
        
        # 已修改评论（管理员手动修改）
        edited_comments_count = ActivityComment.query.filter(
            ActivityComment.is_edited == True
        ).count()
        
        # 今日评论
        today = datetime.now().date()
        today_comments_count = ActivityComment.query.filter(
            db.func.date(ActivityComment.created_at) == today
        ).count()
        
        comments_data = []
        for comment in pagination.items:
            # 关键修复：统一敏感评论判断逻辑
            has_original = comment.original_content is not None and comment.original_content != comment.content
            is_sensitive_comment = comment.has_sensitive_words or has_original
            
            comment_data = {
                'id': comment.id,
                'user_id': comment.user_id,
                'user_nickname': comment.user.nickname if comment.user else '未知用户',
                'activity_id': comment.activity_id,
                'activity_title': comment.activity.title if comment.activity else '未知活动',
                'content': comment.content,
                'original_content': comment.original_content,
                'has_sensitive_words': is_sensitive_comment,  # 使用统一判断
                'is_edited': comment.is_edited,
                'parent_id': comment.parent_id,
                'root_id': comment.root_id,
                'reply_to_user_id': comment.reply_to_user_id,
                'created_at': comment.created_at.isoformat() if comment.created_at else None,
                'reply_count': ActivityComment.query.filter_by(parent_id=comment.id).count()
            }
            
            # 添加回复对象信息
            if comment.reply_to_user_id:
                reply_to_user = User.query.get(comment.reply_to_user_id)
                comment_data['reply_to_nickname'] = reply_to_user.nickname if reply_to_user else None
            
            comments_data.append(comment_data)
        
        return jsonify({
            'success': True,
            'data': {
                'comments': comments_data,
                'statistics': {
                    'total': total_comments,
                    'sensitive': sensitive_comments_count,  # 修复后的敏感评论数
                    'edited': edited_comments_count,
                    'today': today_comments_count
                }
            },
            'pagination': {
                'page': page,
                'per_page': per_page,
                'total': pagination.total,
                'pages': pagination.pages
            }
        })
        
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)})

# 管理员评论编辑API（保持敏感词检测）
@app.route('/admin/api/activity-comments/<int:comment_id>', methods=['PUT'])
@admin_required
def update_activity_comment_admin(comment_id):
    """管理员修改评论内容（保持敏感词检测）"""
    try:
        data = request.get_json()
        content = data.get('content')
        
        if not content:
            return jsonify({'success': False, 'error': '评论内容不能为空'})
        
        comment = ActivityComment.query.get(comment_id)
        if not comment:
            return jsonify({'success': False, 'error': '评论不存在'})
        
        # 敏感词检测 - 保持不变
        processed_content, detected_words = detect_sensitive_words(content)
        
        if processed_content is None:
            return jsonify({'success': False, 'error': '评论内容包含违规内容'})
        
        comment.content = processed_content
        comment.original_content = content if processed_content != content else None
        comment.has_sensitive_words = len(detected_words) > 0
        comment.is_edited = True
        
        db.session.commit()
        
        return jsonify({'success': True, 'message': '评论修改成功'})
    except Exception as e:
        db.session.rollback()
        return jsonify({'success': False, 'error': str(e)})

@app.route('/admin/api/activity-comments/<int:comment_id>', methods=['DELETE'])
@admin_required
def admin_delete_activity_comment(comment_id):
    """管理员删除评论"""
    try:
        comment = ActivityComment.query.get(comment_id)
        if not comment:
            return jsonify({'success': False, 'error': '评论不存在'})
        
        db.session.delete(comment)
        db.session.commit()
        
        return jsonify({'success': True, 'message': '评论删除成功'})
    except Exception as e:
        db.session.rollback()
        return jsonify({'success': False, 'error': str(e)})

# 管理员获取评论回复API
@app.route('/admin/api/activity-comments/<int:comment_id>/replies', methods=['GET'])
@admin_required
def get_comment_replies_admin(comment_id):
    """管理员获取评论的回复列表"""
    try:
        page = request.args.get('page', 1, type=int)
        per_page = request.args.get('per_page', 50, type=int)  # 管理员可以查看更多
        
        comment = ActivityComment.query.get(comment_id)
        if not comment:
            return jsonify({'success': False, 'error': '评论不存在'})
        
        replies = ActivityComment.query.filter_by(parent_id=comment_id)\
                                     .join(User, ActivityComment.user_id == User.id)\
                                     .order_by(ActivityComment.created_at.asc())\
                                     .paginate(page=page, per_page=per_page, error_out=False)
        
        replies_data = []
        for reply in replies.items:
            reply_data = {
                'id': reply.id,
                'user_id': reply.user_id,
                'user_nickname': reply.user.nickname if reply.user else '未知用户',
                'content': reply.content,
                'original_content': reply.original_content,
                'has_sensitive_words': reply.has_sensitive_words or reply.original_content is not None,
                'is_edited': reply.is_edited,
                'created_at': reply.created_at.isoformat() if reply.created_at else None,
                'parent_id': reply.parent_id,
                'reply_to_user_id': reply.reply_to_user_id
            }
            
            # 添加回复对象的昵称
            if reply.reply_to_user_id:
                reply_to_user = User.query.get(reply.reply_to_user_id)
                reply_data['reply_to_nickname'] = reply_to_user.nickname if reply_to_user else None
            elif reply.parent_id:
                parent_comment = ActivityComment.query.get(reply.parent_id)
                if parent_comment:
                    parent_user = User.query.get(parent_comment.user_id)
                    reply_data['reply_to_nickname'] = parent_user.nickname if parent_user else None
            
            replies_data.append(reply_data)
        
        return jsonify({
            'success': True,
            'data': {
                'replies': replies_data
            },
            'pagination': {
                'page': page,
                'per_page': per_page,
                'total': replies.total,
                'pages': replies.pages
            }
        })
        
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)})

# 评论关系图API
@app.route('/admin/api/activity-comments/<int:comment_id>/relation', methods=['GET'])
@admin_required
def get_comment_relation_admin(comment_id):
    """获取评论关系图"""
    try:
        comment = ActivityComment.query.get(comment_id)
        if not comment:
            return jsonify({'success': False, 'error': '评论不存在'})
        
        relations = {
            'current': {
                'id': comment.id,
                'user_id': comment.user_id,
                'user_nickname': comment.user.nickname if comment.user else '未知用户',
                'content': comment.content,
                'original_content': comment.original_content,
                'has_sensitive_words': comment.has_sensitive_words or comment.original_content is not None,
                'created_at': comment.created_at.isoformat() if comment.created_at else None
            }
        }
        
        # 获取父评论
        if comment.parent_id:
            parent_comment = ActivityComment.query.get(comment.parent_id)
            if parent_comment:
                relations['parent'] = {
                    'id': parent_comment.id,
                    'user_id': parent_comment.user_id,
                    'user_nickname': parent_comment.user.nickname if parent_comment.user else '未知用户',
                    'content': parent_comment.content,
                    'original_content': parent_comment.original_content,
                    'has_sensitive_words': parent_comment.has_sensitive_words or parent_comment.original_content is not None,
                    'created_at': parent_comment.created_at.isoformat() if parent_comment.created_at else None
                }
        
        # 获取回复评论
        replies = ActivityComment.query.filter_by(parent_id=comment_id).all()
        if replies:
            relations['replies'] = []
            for reply in replies:
                reply_data = {
                    'id': reply.id,
                    'user_id': reply.user_id,
                    'user_nickname': reply.user.nickname if reply.user else '未知用户',
                    'content': reply.content,
                    'original_content': reply.original_content,
                    'has_sensitive_words': reply.has_sensitive_words or reply.original_content is not None,
                    'created_at': reply.created_at.isoformat() if reply.created_at else None,
                    'reply_to_user_id': reply.reply_to_user_id
                }
                
                # 添加回复对象信息
                if reply.reply_to_user_id:
                    reply_to_user = User.query.get(reply.reply_to_user_id)
                    reply_data['reply_to_nickname'] = reply_to_user.nickname if reply_to_user else None
                
                relations['replies'].append(reply_data)
        
        return jsonify({
            'success': True,
            'data': {
                'relations': relations
            }
        })
        
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)})
# ==================== 消息系统API ====================
@app.route('/api/messages', methods=['GET'])
def get_messages():
    try:
        user_id = request.args.get('user_id')
        friend_id = request.args.get('friend_id')
        
        messages = Message.query.filter(
            or_(
                and_(Message.sender_id == user_id, Message.receiver_id == friend_id),
                and_(Message.sender_id == friend_id, Message.receiver_id == user_id)
            )
        ).order_by(Message.created_at.asc()).all()
        
        Message.query.filter_by(sender_id=friend_id, receiver_id=user_id, is_read=False).update({'is_read': True})
        db.session.commit()
        
        return api_response(200, data=[msg.to_dict() for msg in messages])
    except Exception as e:
        return api_response(500, f'服务器错误: {str(e)}')

# ==================== 好友系统API ====================
@app.route('/api/friendships/status', methods=['GET'])
def get_friendship_status():
    try:
        user_id = request.args.get('user_id')
        friend_id = request.args.get('friend_id')
        
        if not user_id or not friend_id:
            return api_response(400, '参数不完整')
        
        friendship = Friendship.query.filter(
            or_(
                and_(Friendship.user_id == user_id, Friendship.friend_id == friend_id),
                and_(Friendship.user_id == friend_id, Friendship.friend_id == user_id)
            )
        ).first()
        
        status = 'none'
        if friendship:
            status = friendship.status
        
        return api_response(200, data={'status': status})
    except Exception as e:
        return api_response(500, f'服务器错误: {str(e)}')

@app.route('/api/friends', methods=['GET'])
def get_friends_list():
    try:
        user_id = request.args.get('user_id')
        
        if not user_id:
            return api_response(400, '用户ID不能为空')
        
        friendships = Friendship.query.filter_by(
            user_id=user_id,
            status='accepted'
        ).all()
        
        friends = []
        for friendship in friendships:
            friend_user = User.query.get(friendship.friend_id)
            if friend_user:
                friend_data = friend_user.to_dict()
                friend_data['friendship_id'] = friendship.id
                friends.append(friend_data)
        
        return api_response(200, data=friends)
    except Exception as e:
        return api_response(500, f'服务器错误: {str(e)}')

@app.route('/api/friends/requests', methods=['POST'])
def send_friend_request_api():
    try:
        data = get_request_data()
        user_id = data.get('user_id')
        friend_id = data.get('friend_id')
        
        if not user_id or not friend_id:
            return api_response(400, '参数不完整')
        
        if user_id == friend_id:
            return api_response(400, '不能添加自己为好友')
        
        existing = db.session.query(Friendship).filter(
            or_(
                and_(Friendship.user_id == user_id, Friendship.friend_id == friend_id),
                and_(Friendship.user_id == friend_id, Friendship.friend_id == user_id)
            )
        ).first()
        
        if existing:
            return api_response(400, '已发送过好友请求或已是好友')
        
        new_friendship = Friendship(
            user_id=user_id,
            friend_id=friend_id,
            status='pending'
        )
        db.session.add(new_friendship)
        db.session.commit()
        
        return api_response(200, '好友请求发送成功')
    except Exception as e:
        db.session.rollback()
        return api_response(500, f'服务器错误: {str(e)}')

@app.route('/api/friends/received-requests', methods=['GET'])
def get_received_friend_requests_list():
    try:
        user_id = request.args.get('user_id')
        
        print(f"=== 获取收到的好友请求 ===")
        print(f"用户ID: {user_id}")
        
        if not user_id:
            return api_response(400, '用户ID不能为空')
        
        received_requests = Friendship.query.filter_by(
            friend_id=user_id,
            status='pending'
        ).all()
        
        print(f"找到 {len(received_requests)} 条好友请求")
        
        requests_list = []
        for request_item in received_requests:
            sender = User.query.get(request_item.user_id)
            print(f"请求ID: {request_item.id}, 发送者ID: {request_item.user_id}, 发送者: {sender.nickname if sender else '未知'}")
            
            if sender:
                request_data = {
                    'id': request_item.id,
                    'user_id': request_item.user_id,
                    'friend_id': request_item.friend_id,
                    'status': request_item.status,
                    'created_at': request_item.created_at.isoformat() if request_item.created_at else None,
                    'sender_info': {
                        'id': sender.id,
                        'nickname': sender.nickname,
                        'avatar': sender.avatar,
                        'department': sender.department,
                        'level': sender.level,
                        'skilled_sport': sender.skilled_sport
                    }
                }
                requests_list.append(request_data)
                print(f"添加请求数据: {request_data}")
            else:
                print(f"发送者用户 {request_item.user_id} 不存在")
        
        print(f"返回 {len(requests_list)} 条请求数据")
        return api_response(200, data=requests_list)
    except Exception as e:
        print(f"获取好友请求失败: {str(e)}")
        import traceback
        traceback.print_exc()
        return api_response(500, f'服务器错误: {str(e)}')

@app.route('/api/friends/requests/<int:request_id>/handle', methods=['PUT'])
def handle_friend_request_api(request_id):
    try:
        data = get_request_data()
        status = data.get('status')
        
        if status not in ['accepted', 'rejected']:
            return api_response(400, '状态参数错误')
        
        friendship = db.session.query(Friendship).get(request_id)
        if not friendship:
            return api_response(404, '好友请求不存在')
        
        friendship.status = status
        
        if status == 'accepted':
            reverse_exists = db.session.query(Friendship).filter_by(
                user_id=friendship.friend_id,
                friend_id=friendship.user_id
            ).first()
            
            if not reverse_exists:
                reverse_friendship = Friendship(
                    user_id=friendship.friend_id,
                    friend_id=friendship.user_id,
                    status='accepted'
                )
                db.session.add(reverse_friendship)
        
        db.session.commit()
        
        action_text = '接受' if status == 'accepted' else '拒绝'
        return api_response(200, f'已{action_text}好友请求')
    except Exception as e:
        db.session.rollback()
        return api_response(500, f'服务器错误: {str(e)}')

@app.route('/api/friends/<int:friend_id>', methods=['DELETE'])
def delete_friend_api(friend_id):
    try:
        data = get_request_data()
        user_id = data.get('user_id')
        
        if not user_id:
            return api_response(400, '用户ID不能为空')
        
        friendship1 = db.session.query(Friendship).filter_by(
            user_id=user_id,
            friend_id=friend_id
        ).first()
        
        friendship2 = db.session.query(Friendship).filter_by(
            user_id=friend_id,
            friend_id=user_id
        ).first()
        
        if friendship1:
            db.session.delete(friendship1)
        if friendship2:
            db.session.delete(friendship2)
        
        db.session.commit()
        
        return api_response(200, '删除好友成功')
    except Exception as e:
        db.session.rollback()
        return api_response(500, f'服务器错误: {str(e)}')

@app.route('/api/friendships/count', methods=['GET'])
def get_friends_count():
    try:
        user_id = request.args.get('user_id', type=int)
        
        if not user_id:
            return api_response(400, '用户ID不能为空')
        
        friends_count = db.session.query(Friendship).filter_by(
            user_id=user_id,
            status='accepted'
        ).count()
        
        return api_response(200, '获取成功', {'count': friends_count})
        
    except Exception as e:
        return api_response(500, f'获取失败: {str(e)}')

@app.route('/api/users/<int:user_id>/activities-count', methods=['GET'])
def get_user_activities_count(user_id):
    try:
        activities_count = db.session.query(ActivityParticipant).filter_by(
            user_id=user_id,
            status='joined'
        ).count()
        
        return api_response(200, '获取成功', {'count': activities_count})
        
    except Exception as e:
        return api_response(500, f'获取失败: {str(e)}')

# ==================== 运动记录API ====================
@app.route('/api/sport-records', methods=['GET'])
def get_sport_records():
    try:
        user_id = request.args.get('user_id', type=int)
        page = request.args.get('page', 1, type=int)
        limit = request.args.get('limit', 10, type=int)
        filter_type = request.args.get('filter', 'all')
        
        if not user_id:
            return api_response(400, '用户ID不能为空')
        
        query = SportRecord.query.filter_by(user_id=user_id)
        
        if filter_type == 'week':
            start_date = datetime.now().date() - timedelta(days=7)
            query = query.filter(SportRecord.record_date >= start_date)
        elif filter_type == 'month':
            start_date = datetime.now().date() - timedelta(days=30)
            query = query.filter(SportRecord.record_date >= start_date)
        
        records = query.order_by(SportRecord.record_date.desc(), SportRecord.created_at.desc()).paginate(
            page=page, per_page=limit, error_out=False
        )
        
        total_duration = db.session.query(db.func.sum(SportRecord.duration)).filter(
            SportRecord.user_id == user_id
        ).scalar() or 0
        
        sport_types_count = db.session.query(SportRecord.sport_type).filter(
            SportRecord.user_id == user_id
        ).distinct().count()
        
        record_list = []
        for record in records.items:
            record_data = record.to_dict()
            record_list.append(record_data)
        
        response_data = {
            'records': record_list,
            'pagination': {
                'page': page,
                'limit': limit,
                'total': records.total,
                'pages': records.pages
            },
            'stats': {
                'total_duration': total_duration,
                'total_records': records.total,
                'sport_types_count': sport_types_count
            }
        }
        
        return api_response(200, data=response_data)
    except Exception as e:
        return api_response(500, f'服务器错误: {str(e)}')

@app.route('/api/sport-records/<int:record_id>', methods=['GET'])
def get_sport_record_detail(record_id):
    try:
        record = SportRecord.query.get(record_id)
        if not record:
            return api_response(404, '记录不存在')
        
        record_data = record.to_dict()
        
        if record.activity_id:
            activity = Activity.query.get(record.activity_id)
            if activity:
                record_data['activity_info'] = {
                    'id': activity.id,
                    'title': activity.title,
                    'sport_type': activity.sport_type
                }
        
        return api_response(200, data=record_data)
    except Exception as e:
        return api_response(500, f'服务器错误: {str(e)}')

@app.route('/api/sport-records', methods=['POST'])
def add_sport_record():
    try:
        data = get_request_data()
        user_id = data.get('user_id')
        activity_id = data.get('activity_id')
        duration = data.get('duration')
        sport_type = data.get('sport_type')
        record_date = data.get('record_date')
        notes = data.get('notes', '')
        
        if not all([user_id, duration, sport_type]):
            return api_response(400, '缺少必要字段')
        
        if record_date:
            try:
                record_date = datetime.fromisoformat(record_date.replace('Z', '+00:00')).date()
            except:
                record_date = date.today()
        else:
            record_date = date.today()
        
        new_record = SportRecord(
            user_id=user_id,
            activity_id=activity_id,
            duration=duration,
            sport_type=sport_type,
            record_date=record_date,
            notes=notes
        )
        db.session.add(new_record)
        
        user = User.query.get(user_id)
        user.total_sport_duration = (user.total_sport_duration or 0) + duration
        
        db.session.commit()
        
        return api_response(200, '运动记录添加成功', {'record_id': new_record.id})
    except Exception as e:
        db.session.rollback()
        return api_response(500, f'服务器错误: {str(e)}')

@app.route('/api/sport-records/<int:record_id>', methods=['PUT'])
def update_sport_record(record_id):
    try:
        record = SportRecord.query.get(record_id)
        if not record:
            return api_response(404, '记录不存在')
        
        data = get_request_data()
        
        old_duration = record.duration
        
        update_fields = ['duration', 'sport_type', 'record_date', 'notes', 'activity_id']
        for field in update_fields:
            if field in data:
                setattr(record, field, data[field])
        
        if 'duration' in data:
            user = User.query.get(record.user_id)
            if user:
                user.total_sport_duration = (user.total_sport_duration or 0) - old_duration + record.duration
        
        db.session.commit()
        
        return api_response(200, '记录更新成功')
    except Exception as e:
        db.session.rollback()
        return api_response(500, f'服务器错误: {str(e)}')

@app.route('/api/sport-records/<int:record_id>', methods=['DELETE'])
def delete_sport_record(record_id):
    try:
        record = SportRecord.query.get(record_id)
        if not record:
            return api_response(404, '记录不存在')
        
        user = User.query.get(record.user_id)
        if user and user.total_sport_duration:
            user.total_sport_duration = max(0, user.total_sport_duration - record.duration)
        
        db.session.delete(record)
        db.session.commit()
        
        return api_response(200, '删除成功')
    except Exception as e:
        db.session.rollback()
        return api_response(500, f'服务器错误: {str(e)}')

@app.route('/api/users/<int:user_id>/recent-activities', methods=['GET'])
def get_user_recent_activities(user_id):
    try:
        limit = request.args.get('limit', 5, type=int)
        
        participants = ActivityParticipant.query.filter_by(
            user_id=user_id, status='joined'
        ).order_by(ActivityParticipant.joined_at.desc()).limit(limit).all()
        
        activities = []
        for participant in participants:
            activity = Activity.query.get(participant.activity_id)
            if activity and activity.status == 'approved':
                activities.append({
                    'id': activity.id,
                    'title': activity.title,
                    'sport_type': activity.sport_type,
                    'activity_time': activity.activity_time.isoformat() if activity.activity_time else None
                })
        
        return api_response(200, data=activities)
    except Exception as e:
        return api_response(500, f'服务器错误: {str(e)}')

# ==================== 排行榜API ====================
@app.route('/api/rankings/duration', methods=['GET'])
def get_duration_rankings():
    try:
        rankings = User.query.filter(User.total_sport_duration > 0)\
                           .order_by(desc(User.total_sport_duration))\
                           .limit(50)\
                           .all()
        return api_response(200, data=[user.to_dict() for user in rankings])
    except Exception as e:
        return api_response(500, f'服务器错误: {str(e)}')

@app.route('/api/rankings/activities', methods=['GET'])
def get_activities_rankings():
    try:
        rankings = User.query.filter(User.total_activities > 0)\
                        .order_by(desc(User.total_activities))\
                        .limit(50)\
                        .all()
        return api_response(200, data=[user.to_dict() for user in rankings])
    except Exception as e:
        return api_response(500, f'服务器错误: {str(e)}')

# ==================== 举报系统API ====================
ALLOWED_EXTENSIONS = {'png', 'jpg', 'jpeg', 'gif'}
MAX_FILE_SIZE = 2 * 1024 * 1024

def allowed_file(filename):
    return '.' in filename and \
           filename.rsplit('.', 1)[1].lower() in ALLOWED_EXTENSIONS

# 举报类型映射
REPORT_TYPE_MAPPING = {
    'inappropriate_speech': '不当言论',
    'harassment': '骚扰行为',
    'false_information': '虚假信息',
    'spam_ad': '垃圾广告',
    'other': '其他'
}
@app.route('/api/reports/upload', methods=['POST'])
def upload_report_evidence_temp():
    """临时上传举报证据图片（无需认证）"""
    try:
        if 'evidence' not in request.files:
            return jsonify({
                'code': 400,
                'message': '没有文件',
                'data': None
            }), 400
        
        file = request.files['evidence']
        if file.filename == '':
            return jsonify({
                'code': 400,
                'message': '没有选择文件',
                'data': None
            }), 400
        
        if file and allowed_file(file.filename):
            # 检查文件大小
            file.seek(0, 2)
            file_size = file.tell()
            file.seek(0)
            
            if file_size > MAX_FILE_SIZE:
                return jsonify({
                    'code': 400,
                    'message': '文件大小不能超过2MB',
                    'data': None
                }), 400
            
            # 生成唯一文件名
            import uuid
            import os
            
            ext = file.filename.rsplit('.', 1)[1].lower()
            filename = f"{uuid.uuid4().hex}.{ext}"
            
            # 创建上传目录
            upload_dir = os.path.join('static', 'uploads', 'reports')
            os.makedirs(upload_dir, exist_ok=True)
            
            # 保存文件
            file_path = os.path.join(upload_dir, filename)
            file.save(file_path)
            
            # 返回访问URL
            file_url = f"/static/uploads/reports/{filename}"
            
            print(f"临时文件上传成功: {file_url}")
            
            return jsonify({
                'code': 200,
                'message': '上传成功',
                'data': {
                    'url': file_url
                }
            })
        else:
            return jsonify({
                'code': 400,
                'message': '不支持的文件类型，仅支持png, jpg, jpeg, gif',
                'data': None
            }), 400
            
    except Exception as e:
        print(f"临时文件上传错误: {str(e)}")
        import traceback
        print(traceback.format_exc())
        return jsonify({
            'code': 500,
            'message': '上传失败',
            'data': None
        }), 500

@app.route('/api/reports', methods=['POST'])
def submit_report_temp():
    try:
        data = request.get_json()
        print("=== 收到临时举报提交请求 ===")
        print(f"请求数据: {data}")
        
        required_fields = ['reporter_id', 'reported_user_id', 'report_type', 'content']
        for field in required_fields:
            if field not in data or not data[field]:
                return jsonify({
                    'code': 400,
                    'message': f'缺少必填字段: {field}',
                    'data': None
                }), 400
        
        reporter_id = data['reporter_id']
        reported_user_id = data['reported_user_id']
        report_type = data['report_type']
        content = data['content']
        evidence = data.get('evidence', '')
        
        # 使用前端定义的举报类型
        valid_report_types = ['inappropriate_speech', 'harassment', 'false_information', 'spam_ad', 'other']
        if report_type not in valid_report_types:
            print(f"无效的举报类型: {report_type}")
            return jsonify({
                'code': 400,
                'message': f'无效的举报类型: {report_type}',
                'data': None
            }), 400
        
        # 内容长度验证
        if len(content) < 10:
            return jsonify({
                'code': 400,
                'message': '举报内容至少需要10个字',
                'data': None
            }), 400
        
        if len(content) > 500:
            return jsonify({
                'code': 400,
                'message': '举报内容不能超过500字',
                'data': None
            }), 400
        
        # 用户存在性验证
        reporter_user = User.query.get(reporter_id)
        if not reporter_user:
            return jsonify({
                'code': 404,
                'message': '举报用户不存在',
                'data': None
            }), 404
        
        reported_user = User.query.get(reported_user_id)
        if not reported_user:
            return jsonify({
                'code': 404,
                'message': '被举报用户不存在',
                'data': None
            }), 404
        
        if reporter_id == reported_user_id:
            return jsonify({
                'code': 400,
                'message': '不能举报自己',
                'data': None
            }), 400
        
        # 重复举报检查
        from datetime import datetime, timedelta
        twenty_four_hours_ago = datetime.utcnow() - timedelta(hours=24)
        
        existing_report = Report.query.filter(
            Report.reporter_id == reporter_id,
            Report.reported_user_id == reported_user_id,
            Report.report_type == report_type,
            Report.status == 'pending',
            Report.created_at >= twenty_four_hours_ago
        ).first()
        
        if existing_report:
            return jsonify({
                'code': 400,
                'message': '您已经在24小时内提交过相同类型的举报，请等待处理',
                'data': None
            }), 400
        
        # 证据URL长度验证
        if evidence and len(evidence) > 500:
            return jsonify({
                'code': 400,
                'message': '证据URL过长',
                'data': None
            }), 400
        
        # 创建举报记录
        new_report = Report(
            reporter_id=reporter_id,
            reported_user_id=reported_user_id,
            report_type=report_type,
            content=content,
            evidence=evidence,
            status='pending',
            admin_notes=None,
            created_at=datetime.utcnow(),
            resolved_at=None
        )
        
        db.session.add(new_report)
        db.session.commit()
        
        print(f"临时举报提交成功: ID={new_report.id}, 举报人={reporter_id}, 被举报人={reported_user_id}, 证据={evidence}")
        
        return jsonify({
            'code': 200,
            'message': '举报提交成功',
            'data': {
                'report_id': new_report.id,
                'created_at': new_report.created_at.isoformat()
            }
        })
        
    except Exception as e:
        db.session.rollback()
        import traceback
        print(f"临时举报提交错误: {str(e)}")
        print(traceback.format_exc())
        return jsonify({
            'code': 500,
            'message': f'服务器错误: {str(e)}',
            'data': None
        }), 500

# 管理接口保持不变
@app.route('/admin/api/reports/<int:report_id>')
@admin_required
def get_admin_report_detail(report_id):
    """获取举报详情"""
    try:
        # 使用 join 加载关联的用户数据
        report = Report.query\
            .options(
                db.joinedload(Report.reporter),
                db.joinedload(Report.reported_user)
            )\
            .filter(Report.id == report_id)\
            .first()
        
        if not report:
            return jsonify({
                'success': False,
                'error': '举报不存在'
            }), 404
        
        # 构建响应数据
        report_data = {
            'id': report.id,
            'reporter_id': report.reporter_id,
            'reporter_nickname': report.reporter.nickname if report.reporter else None,
            'reported_user_id': report.reported_user_id,
            'reported_user_nickname': report.reported_user.nickname if report.reported_user else None,
            'report_type': report.report_type,
            'report_type_display': report.report_type_display,
            'content': report.content,
            'evidence': report.evidence,
            'status': report.status,
            'admin_notes': report.admin_notes,
            'created_at': report.created_at.isoformat() if report.created_at else None,
            'resolved_at': report.resolved_at.isoformat() if report.resolved_at else None
        }
        
        print(f"返回举报详情: ID={report_id}, 证据={report.evidence}")
        
        return jsonify({
            'success': True,
            'report': report_data
        })
        
    except Exception as e:
        print(f"获取举报详情失败: {str(e)}")
        import traceback
        print(f"详细错误: {traceback.format_exc()}")
        
        return jsonify({
            'success': False,
            'error': '服务器内部错误'
        }), 500

@app.route('/admin/api/reports/<int:report_id>/process', methods=['POST'])
@admin_required
def process_report(report_id):
    """开始处理举报"""
    try:
        report = Report.query.get(report_id)
        if not report:
            return jsonify({'success': False, 'error': '举报不存在'})
        
        report.status = 'processing'
        db.session.commit()
        return jsonify({'success': True})
    except Exception as e:
        db.session.rollback()
        return jsonify({'success': False, 'error': str(e)})

@app.route('/admin/api/reports/<int:report_id>/resolve', methods=['POST'])
@admin_required
def resolve_report(report_id):
    """解决举报"""
    try:
        report = Report.query.get(report_id)
        if not report:
            return jsonify({'success': False, 'error': '举报不存在'})
        
        report.status = 'resolved'
        report.resolved_at = datetime.utcnow()
        db.session.commit()
        return jsonify({'success': True})
    except Exception as e:
        db.session.rollback()
        return jsonify({'success': False, 'error': str(e)})

@app.route('/admin/api/reports/<int:report_id>/reject', methods=['POST'])
@admin_required
def reject_report(report_id):
    """拒绝举报"""
    try:
        report = Report.query.get(report_id)
        if not report:
            return jsonify({'success': False, 'error': '举报不存在'})
        
        report.status = 'rejected'
        report.resolved_at = datetime.utcnow()
        db.session.commit()
        return jsonify({'success': True})
    except Exception as e:
        db.session.rollback()
        return jsonify({'success': False, 'error': str(e)})

@app.route('/admin/api/reports/<int:report_id>/notes', methods=['POST'])
@admin_required
def update_report_notes(report_id):
    """更新举报备注"""
    try:
        data = request.get_json()
        notes = data.get('notes', '')
        
        report = Report.query.get(report_id)
        if not report:
            return jsonify({'success': False, 'error': '举报不存在'})
        
        report.admin_notes = notes
        db.session.commit()
        return jsonify({'success': True})
    except Exception as e:
        db.session.rollback()
        return jsonify({'success': False, 'error': str(e)})
    
@app.route('/admin/reports')
@admin_required
def admin_reports_page():
    """举报管理页面"""
    try:
        print("=== 进入举报管理页面 ===")
        
        # 使用 join 加载关联的用户数据
        reports = Report.query\
            .options(
                db.joinedload(Report.reporter),
                db.joinedload(Report.reported_user)
            )\
            .order_by(Report.created_at.desc())\
            .all()
        
        print(f"找到 {len(reports)} 条举报记录")
        
        # 详细打印每条举报信息
        for i, report in enumerate(reports):
            print(f"举报 {i+1}: ID={report.id}, 举报人={report.reporter.nickname if report.reporter else 'None'}, "
                  f"被举报人={report.reported_user.nickname if report.reported_user else 'None'}, "
                  f"状态={report.status}, 证据={report.evidence}")
        
        # 渲染模板
        response = make_response(render_template('reports.html', reports=reports))
        
        print("=== 成功渲染举报管理页面 ===")
        return response
        
    except Exception as e:
        print(f"!!! 举报管理页面错误: {str(e)}")
        import traceback
        print(f"!!! 详细错误信息: {traceback.format_exc()}")
        
        return f"服务器错误: {str(e)}", 500

@app.route('/api/users/<int:user_id>/reports', methods=['GET'])
@login_required
def get_user_reports(user_id):
    """获取用户的举报记录"""
    try:
        page = request.args.get('page', 1, type=int)
        per_page = request.args.get('per_page', 10, type=int)
        status_filter = request.args.get('status', '')
        
        # 构建查询
        query = Report.query.filter_by(reporter_id=user_id)
        
        # 支持所有状态：pending, processing, resolved, rejected
        if status_filter and status_filter != 'all':
            query = query.filter(Report.status == status_filter)
        
        # 按时间倒序排列
        reports = query.order_by(Report.created_at.desc()).paginate(
            page=page, per_page=per_page, error_out=False
        )
        
        report_list = []
        for report in reports.items:
            report_data = {
                'id': report.id,
                'reported_user_id': report.reported_user_id,
                'report_type': report.report_type,
                'report_type_display': report.report_type_display,
                'content': report.content,
                'evidence': report.evidence,
                'status': report.status,
                'admin_notes': report.admin_notes,
                'created_at': report.created_at.isoformat() if report.created_at else None,
                'resolved_at': report.resolved_at.isoformat() if report.resolved_at else None
            }
            
            # 添加被举报用户信息
            if report.reported_user:
                report_data['reported_user_info'] = {
                    'id': report.reported_user.id,
                    'nickname': report.reported_user.nickname,
                    'avatar': report.reported_user.avatar
                }
            
            report_list.append(report_data)
        
        return jsonify({
            'code': 200,
            'message': '获取成功',
            'data': {
                'reports': report_list,
                'total': reports.total,
                'page': page,
                'per_page': per_page,
                'pages': reports.pages,
                'has_more': reports.has_next
            }
        })
        
    except Exception as e:
        return jsonify({
            'code': 500,
            'message': f'服务器错误: {str(e)}',
            'data': None
        })
@app.route('/api/reports/user/<int:user_id>', methods=['GET'])
def get_user_reports_public(user_id):
    """获取用户的举报记录（无需认证）"""
    try:
        page = request.args.get('page', 1, type=int)
        per_page = request.args.get('per_page', 10, type=int)
        status_filter = request.args.get('status', '')
        
        # 构建查询
        query = Report.query.filter_by(reporter_id=user_id)
        
        # 支持所有状态：pending, processing, resolved, rejected
        if status_filter and status_filter != 'all':
            query = query.filter(Report.status == status_filter)
        
        # 按时间倒序排列
        reports = query.order_by(Report.created_at.desc()).paginate(
            page=page, per_page=per_page, error_out=False
        )
        
        report_list = []
        for report in reports.items:
            report_data = {
                'id': report.id,
                'reported_user_id': report.reported_user_id,
                'report_type': report.report_type,
                'report_type_display': report.report_type_display,
                'content': report.content,
                'evidence': report.evidence,
                'status': report.status,
                'admin_notes': report.admin_notes,
                'created_at': report.created_at.isoformat() if report.created_at else None,
                'resolved_at': report.resolved_at.isoformat() if report.resolved_at else None
            }
            
            # 添加被举报用户信息
            if report.reported_user:
                report_data['reported_user_info'] = {
                    'id': report.reported_user.id,
                    'nickname': report.reported_user.nickname,
                    'avatar': report.reported_user.avatar
                }
            
            report_list.append(report_data)
        
        return jsonify({
            'code': 200,
            'message': '获取成功',
            'data': {
                'reports': report_list,
                'total': reports.total,
                'page': page,
                'per_page': per_page,
                'pages': reports.pages,
                'has_more': reports.has_next
            }
        })
        
    except Exception as e:
        return jsonify({
            'code': 500,
            'message': f'服务器错误: {str(e)}',
            'data': None
        })
@app.route('/api/reports/<int:report_id>', methods=['DELETE'])
def delete_report(report_id):
    """删除举报记录"""
    try:
        report = Report.query.get(report_id)
        if not report:
            return jsonify({
                'code': 404,
                'message': '举报记录不存在',
                'data': None
            }), 404
        
        # 这里可以添加权限检查，比如只能删除自己的举报记录
        # 或者只有管理员可以删除
        
        db.session.delete(report)
        db.session.commit()
        
        print(f"举报记录删除成功: ID={report_id}")
        
        return jsonify({
            'code': 200,
            'message': '删除成功',
            'data': None
        })
        
    except Exception as e:
        db.session.rollback()
        print(f"删除举报记录失败: {str(e)}")
        return jsonify({
            'code': 500,
            'message': f'删除失败: {str(e)}',
            'data': None
        }), 500
@app.route('/api/reports/<int:report_id>', methods=['GET'])
def get_report_detail(report_id):
    """获取单个举报详情（无需认证）"""
    try:
        print(f"=== 获取举报详情: ID={report_id} ===")
        
        # 使用 join 加载关联的用户数据
        report = Report.query\
            .options(
                db.joinedload(Report.reporter),
                db.joinedload(Report.reported_user)
            )\
            .filter(Report.id == report_id)\
            .first()
        
        if not report:
            print(f"举报不存在: ID={report_id}")
            return jsonify({
                'code': 404,
                'message': '举报记录不存在',
                'data': None
            }), 404
        
        # 构建响应数据
        report_data = {
            'id': report.id,
            'reporter_id': report.reporter_id,
            'reported_user_id': report.reported_user_id,
            'report_type': report.report_type,
            'report_type_display': report.report_type_display,
            'content': report.content,
            'evidence': report.evidence,
            'status': report.status,
            'admin_notes': report.admin_notes,
            'created_at': report.created_at.isoformat() if report.created_at else None,
            'resolved_at': report.resolved_at.isoformat() if report.resolved_at else None
        }
        
        # 添加被举报用户信息
        if report.reported_user:
            report_data['reported_user_info'] = {
                'id': report.reported_user.id,
                'nickname': report.reported_user.nickname,
                'avatar': report.reported_user.avatar
            }
        
        # 添加举报人信息（可选）
        if report.reporter:
            report_data['reporter_info'] = {
                'id': report.reporter.id,
                'nickname': report.reporter.nickname,
                'avatar': report.reporter.avatar
            }
        
        print(f"返回举报详情: ID={report_id}, 状态={report.status}, 证据={report.evidence}")
        
        return jsonify({
            'code': 200,
            'message': '获取成功',
            'data': report_data
        })
        
    except Exception as e:
        print(f"获取举报详情失败: {str(e)}")
        import traceback
        print(f"详细错误: {traceback.format_exc()}")
        
        return jsonify({
            'code': 500,
            'message': f'服务器错误: {str(e)}',
            'data': None
        }), 500
# ==================== 辅助函数 ====================
def notify_users_about_new_activity(activity):
    skilled_users = User.query.filter(User.skilled_sport == activity.sport_type).all()
    for user in skilled_users:
        if user.id != activity.creator_id:
            send_system_message(user.id, f'您擅长的{activity.sport_type}有新活动发布了！')

def send_system_message(user_id, content):
    system_message = Message(
        sender_id=1,
        receiver_id=user_id,
        content=content,
        message_type='system'
    )
    db.session.add(system_message)
    db.session.commit()

# ==================== 管理员页面路由 ====================
@app.route('/admin')
def admin_login_page():
    if session.get('admin_logged_in'):
        return redirect(url_for('admin_dashboard'))
    return render_template('login.html')

def allowed_file(filename):
    return '.' in filename and \
           filename.rsplit('.', 1)[1].lower() in ALLOWED_EXTENSIONS
#系统公告实现
@app.route('/admin/announcements')
@admin_required
def admin_announcements():
    announcements = Announcement.query.order_by(Announcement.created_at.desc()).all()
    return render_template('announcements.html', announcements=announcements)

# 公告管理API
# 在公告相关的路由上移除登录验证
# 系统公告API - 公开访问，不需要登录
@app.route('/api/announcements', methods=['GET'])
def get_announcements():
    try:
        announcements = Announcement.query.filter_by(is_active=True).order_by(Announcement.created_at.desc()).all()
        
        announcements_data = []
        for announcement in announcements:
            announcement_data = announcement.to_dict()
            announcements_data.append(announcement_data)
            
        return {
            'code': 200,
            'message': 'success',
            'data': {
                'announcements': announcements_data
            }
        }
    except Exception as e:
        return {
            'code': 500,
            'message': f'获取公告失败: {str(e)}',
            'data': None
        }
@app.route('/admin/api/announcements', methods=['POST'])
@admin_required
def create_announcement():
    """创建公告"""
    try:
        data = request.get_json()
        title = data.get('title')
        content = data.get('content')
        is_active = data.get('is_active', True)
        
        if not title or not content:
            return jsonify({'success': False, 'error': '标题和内容不能为空'})
        
        # 获取当前管理员ID
        publisher_id = g.user_id
        
        new_announcement = Announcement(
            title=title,
            content=content,
            publisher_id=publisher_id,
            is_active=is_active
        )
        
        db.session.add(new_announcement)
        db.session.commit()
        
        return jsonify({
            'success': True, 
            'message': '公告发布成功',
            'data': new_announcement.to_dict()
        })
        
    except Exception as e:
        db.session.rollback()
        return jsonify({'success': False, 'error': str(e)})

@app.route('/admin/api/announcements/<int:announcement_id>', methods=['PUT'])
@admin_required
def update_announcement(announcement_id):
    """更新公告"""
    try:
        data = request.get_json()
        title = data.get('title')
        content = data.get('content')
        is_active = data.get('is_active')
        
        announcement = Announcement.query.get(announcement_id)
        if not announcement:
            return jsonify({'success': False, 'error': '公告不存在'})
        
        if title is not None:
            announcement.title = title
        if content is not None:
            announcement.content = content
        if is_active is not None:
            announcement.is_active = is_active
        
        db.session.commit()
        
        return jsonify({
            'success': True, 
            'message': '公告更新成功',
            'data': announcement.to_dict()
        })
        
    except Exception as e:
        db.session.rollback()
        return jsonify({'success': False, 'error': str(e)})

@app.route('/admin/api/announcements/<int:announcement_id>', methods=['DELETE'])
@admin_required
def delete_announcement(announcement_id):
    """删除公告"""
    try:
        announcement = Announcement.query.get(announcement_id)
        if not announcement:
            return jsonify({'success': False, 'error': '公告不存在'})
        
        db.session.delete(announcement)
        db.session.commit()
        
        return jsonify({'success': True, 'message': '公告删除成功'})
        
    except Exception as e:
        db.session.rollback()
        return jsonify({'success': False, 'error': str(e)})

@app.route('/admin/api/announcements/<int:announcement_id>/toggle', methods=['POST'])
@admin_required
def toggle_announcement(announcement_id):
    """切换公告状态"""
    try:
        data = request.get_json()
        is_active = data.get('is_active')
        
        announcement = Announcement.query.get(announcement_id)
        if not announcement:
            return jsonify({'success': False, 'error': '公告不存在'})
        
        announcement.is_active = is_active
        db.session.commit()
        
        action = '发布' if is_active else '下架'
        return jsonify({
            'success': True, 
            'message': f'公告{action}成功',
            'data': announcement.to_dict()
        })
        
    except Exception as e:
        db.session.rollback()
        return jsonify({'success': False, 'error': str(e)})

@app.route('/admin/api/announcements/<int:announcement_id>', methods=['GET'])
@admin_required
def get_announcement_detail(announcement_id):
    """获取公告详情"""
    try:
        announcement = Announcement.query\
            .options(db.joinedload(Announcement.publisher))\
            .filter(Announcement.id == announcement_id)\
            .first()
        
        if not announcement:
            return jsonify({'success': False, 'error': '公告不存在'})
        
        return jsonify({
            'success': True, 
            'data': announcement.to_dict()
        })
        
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)})

@app.route('/api/announcements/new', methods=['GET'])
@login_required
def get_new_announcement():
    """获取最新未读公告"""
    try:
        user_id = g.user_id
        
        # 查找最新的未读公告
        new_announcement = Announcement.query\
            .options(db.joinedload(Announcement.publisher))\
            .filter(
                Announcement.is_active == True
            )\
            .order_by(Announcement.created_at.desc())\
            .first()
        
        if new_announcement:
            return jsonify({
                'code': 200,
                'message': '获取成功',
                'data': {
                    'announcement': {
                        'id': new_announcement.id,
                        'title': new_announcement.title,
                        'content': new_announcement.content,
                        'publisher_nickname': new_announcement.publisher.nickname if new_announcement.publisher else '系统',
                        'created_at': new_announcement.created_at.isoformat() if new_announcement.created_at else None
                    }
                }
            })
        else:
            return jsonify({
                'code': 404,
                'message': '没有新公告',
                'data': None
            })
            
    except Exception as e:
        return jsonify({
            'code': 500,
            'message': f'服务器错误: {str(e)}',
            'data': None
        })

@app.route('/api/announcements/<int:announcement_id>/read', methods=['POST'])
@login_required
def mark_announcement_read(announcement_id):
    """标记公告为已读"""
    try:
        user_id = g.user_id
        
        # 检查公告是否存在
        announcement = Announcement.query.get(announcement_id)
        if not announcement:
            return jsonify({
                'code': 404,
                'message': '公告不存在',
                'data': None
            })
        
    except Exception as e:
        db.session.rollback()
        return jsonify({
            'code': 500,
            'message': f'服务器错误: {str(e)}',
            'data': None
        })

# 管理员API接口
@app.route('/admin/api/activities/<int:activity_id>/approve', methods=['POST'])
@admin_required
def approve_activity(activity_id):
    try:
        activity = Activity.query.get(activity_id)
        if activity:
            activity.status = 'approved'
            db.session.commit()
            
            # 新增：活动审核通过后创建匹配提醒
            create_match_notifications(activity_id, activity.sport_type, activity.creator_id)
            
            return jsonify({'success': True})
        return jsonify({'success': False, 'error': '活动不存在'})
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)})
@app.route('/admin/api/users')
@admin_required
def get_users():
    try:
        users = User.query.order_by(User.created_at.desc()).all()
        
        users_list = []
        for user in users:
            participated_activities_count = ActivityParticipant.query.filter_by(
                user_id=user.id, 
                status='joined'
            ).count()
            
            created_activities_count = Activity.query.filter_by(
                creator_id=user.id
            ).count()
            
            total_duration_result = db.session.query(db.func.sum(SportRecord.duration)).filter(
                SportRecord.user_id == user.id
            ).scalar()
            total_sport_duration = total_duration_result or 0
            
            users_list.append({
                'id': user.id,
                'username': user.username,
                'nickname': user.nickname,
                'department': user.department,
                'skilled_sport': user.skilled_sport,
                'total_sport_duration': total_sport_duration,
                'activity_count': participated_activities_count,
                'created_activities_count': created_activities_count,
                'is_banned': user.is_banned,
                'created_at': user.created_at.strftime('%Y-%m-%d %H:%M:%S') if user.created_at else '',
                'avatar': user.avatar
            })
        
        return jsonify({'success': True, 'data': users_list})
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)})

@app.route('/admin/api/users/<int:user_id>/unban', methods=['POST'])
@admin_required
def unban_user(user_id):
    try:
        user = User.query.get(user_id)
        if user:
            user.is_banned = False
            db.session.commit()
            return jsonify({'success': True})
        return jsonify({'success': False, 'error': '用户不存在'})
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)})

@app.route('/admin/api/users/<int:user_id>/ban', methods=['POST'])
@admin_required
def ban_user(user_id):
    try:
        user = User.query.get(user_id)
        if user:
            user.is_banned = True
            db.session.commit()
            return jsonify({'success': True})
        return jsonify({'success': False, 'error': '用户不存在'})
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)})


# 处理举报
@app.route('/admin/api/reports/<int:report_id>/handle', methods=['POST'])
@admin_required
def handle_report(report_id):
    try:
        data = request.get_json()
        action = data.get('action')
        
        report = Report.query.get(report_id)
        if not report:
            return jsonify({'success': False, 'error': '举报不存在'})
        
        if action == 'approve':
            user = User.query.get(report.reported_user_id)
            if user:
                user.is_banned = True
            report.status = 'resolved'
        elif action == 'reject':
            report.status = 'rejected'
        else:
            return jsonify({'success': False, 'error': '操作类型错误'})
        
        db.session.commit()
        return jsonify({'success': True})
    except Exception as e:
        db.session.rollback()
        return jsonify({'success': False, 'error': str(e)})


# ==================== 敏感词管理API（性能优化版） ====================
@app.route('/admin/api/sensitive-words')
@admin_required
def get_sensitive_words():
    try:
        # 使用更简单的查询，避免关联查询导致的性能问题
        words = SensitiveWord.query.with_entities(
            SensitiveWord.id,
            SensitiveWord.word,
            SensitiveWord.level,
            SensitiveWord.replacement,
            SensitiveWord.is_active,
            SensitiveWord.created_at
        ).order_by(SensitiveWord.created_at.desc()).all()
        
        # 手动构建响应数据，避免复杂的to_dict方法
        words_data = []
        for word in words:
            words_data.append({
                'id': word.id,
                'word': word.word,
                'level': word.level,
                'replacement': word.replacement,
                'is_active': word.is_active,
                'created_at': word.created_at.isoformat() if word.created_at else None
            })
            
        return jsonify({
            'success': True, 
            'data': words_data
        })
    except Exception as e:
        print(f"获取敏感词列表错误: {str(e)}")
        return jsonify({'success': False, 'error': '加载失败'})

@app.route('/admin/api/sensitive-words', methods=['POST'])
@admin_required
def add_sensitive_word():
    try:
        data = request.get_json()
        word = data.get('word', '').strip()
        level = data.get('level', 'warning')
        replacement = data.get('replacement', '').strip() or None
        
        if not word:
            return jsonify({'success': False, 'error': '敏感词不能为空'})
        
        # 检查是否存在（不区分大小写）
        existing = SensitiveWord.query.filter(
            db.func.lower(SensitiveWord.word) == db.func.lower(word)
        ).first()
        if existing:
            return jsonify({'success': False, 'error': '该敏感词已存在'})
        
        new_word = SensitiveWord(
            word=word,
            level=level,
            replacement=replacement,
            created_by=1
        )
        db.session.add(new_word)
        db.session.commit()
        
        return jsonify({'success': True, 'message': '敏感词添加成功'})
    except Exception as e:
        db.session.rollback()
        print(f"添加敏感词错误: {str(e)}")
        return jsonify({'success': False, 'error': '添加失败'})

@app.route('/admin/api/sensitive-words/<int:word_id>', methods=['PUT'])
@admin_required
def update_sensitive_word(word_id):
    try:
        data = request.get_json()
        word = SensitiveWord.query.get(word_id)
        
        if not word:
            return jsonify({'success': False, 'error': '敏感词不存在'})
        
        if 'word' in data:
            new_word = data['word'].strip()
            if new_word and new_word != word.word:
                # 检查新词是否已存在
                existing = SensitiveWord.query.filter(
                    db.func.lower(SensitiveWord.word) == db.func.lower(new_word),
                    SensitiveWord.id != word_id
                ).first()
                if existing:
                    return jsonify({'success': False, 'error': '该敏感词已存在'})
                word.word = new_word
        
        if 'level' in data:
            word.level = data['level']
        if 'replacement' in data:
            word.replacement = data['replacement'].strip() or None
        
        db.session.commit()
        return jsonify({'success': True, 'message': '敏感词更新成功'})
    except Exception as e:
        db.session.rollback()
        print(f"更新敏感词错误: {str(e)}")
        return jsonify({'success': False, 'error': '更新失败'})

@app.route('/admin/api/sensitive-words/<int:word_id>', methods=['DELETE'])
@admin_required
def delete_sensitive_word(word_id):
    try:
        word = SensitiveWord.query.get(word_id)
        if not word:
            return jsonify({'success': False, 'error': '敏感词不存在'})
        
        db.session.delete(word)
        db.session.commit()
        return jsonify({'success': True, 'message': '敏感词删除成功'})
    except Exception as e:
        db.session.rollback()
        print(f"删除敏感词错误: {str(e)}")
        return jsonify({'success': False, 'error': '删除失败'})
# ==================== 消息内容检测函数 ====================
def detect_sensitive_content(content):
    try:
        sensitive_words = SensitiveWord.query.filter_by(is_active=True).all()
        detected_words = []
        modified_content = content
        
        for word_obj in sensitive_words:
            if word_obj.word in content:
                detected_words.append({
                    'word': word_obj.word,
                    'level': word_obj.level,
                    'replacement': word_obj.replacement
                })
                
                if word_obj.level == 'block' and word_obj.replacement:
                    modified_content = modified_content.replace(word_obj.word, word_obj.replacement)
        
        return {
            'has_sensitive': len(detected_words) > 0,
            'detected_words': detected_words,
            'modified_content': modified_content,
            'should_block': any(word['level'] == 'block' for word in detected_words)
        }
    except Exception as e:
        print(f"敏感词检测错误: {e}")
        return {
            'has_sensitive': False,
            'detected_words': [],
            'modified_content': content,
            'should_block': False
        }
    
@app.route('/api/sensitive-words', methods=['GET'])
def get_sensitive_words_public():
    try:
        is_active = request.args.get('is_active', 1, type=int)
        
        sensitive_words = SensitiveWord.query.filter_by(is_active=is_active).all()
        
        words_list = []
        for word in sensitive_words:
            words_list.append({
                'id': word.id,
                'word': word.word,
                'level': word.level,
                'replacement': word.replacement,
                'is_active': word.is_active
            })
        
        return api_response(200, '获取成功', words_list)
        
    except Exception as e:
        return api_response(500, f'服务器错误: {str(e)}')

@app.route('/api/messages/read', methods=['POST'])
def mark_messages_as_read():
    try:
        data = get_request_data()
        user_id = data.get('user_id')
        message_ids = data.get('message_ids', [])
        
        if not user_id or not message_ids:
            return api_response(400, '参数错误')
        
        messages = Message.query.filter(
            Message.id.in_(message_ids),
            Message.receiver_id == user_id
        ).all()
        
        for message in messages:
            message.is_read = True
        
        db.session.commit()
        
        return api_response(200, '标记成功')
        
    except Exception as e:
        return api_response(500, f'服务器错误: {str(e)}')

# ==================== 消息管理API ====================
@app.route('/admin/api/messages')
@admin_required
def get_all_messages():
    try:
        page = request.args.get('page', 1, type=int)
        per_page = request.args.get('per_page', 20, type=int)
        search = request.args.get('search', '')
        
        # 使用 join 加载关联的用户数据
        query = Message.query\
            .options(
                db.joinedload(Message.sender),
                db.joinedload(Message.receiver)
            )
        
        if search:
            query = query.filter(Message.content.contains(search))
        
        messages = query.order_by(Message.created_at.desc()).paginate(
            page=page, per_page=per_page, error_out=False
        )
        
        result = {
            'messages': [msg.to_dict() for msg in messages.items],
            'total': messages.total,
            'pages': messages.pages,
            'current_page': page
        }
        
        return jsonify({'success': True, 'data': result})
    except Exception as e:
        print(f"获取消息列表失败: {str(e)}")
        return jsonify({'success': False, 'error': str(e)})

@app.route('/admin/api/messages/<int:message_id>', methods=['PUT'])
@admin_required
def update_message_content(message_id):
    try:
        data = request.get_json()
        new_content = data.get('content')
        
        if not new_content:
            return jsonify({'success': False, 'error': '消息内容不能为空'})
        
        message = Message.query.get(message_id)
        if not message:
            return jsonify({'success': False, 'error': '消息不存在'})
        
        if not message.is_modified:
            message.original_content = message.content
        
        message.content = new_content
        message.is_modified = True
        message.modified_by = 1
        message.modified_at = datetime.now()
        
        db.session.commit()
        
        return jsonify({'success': True, 'message': '消息修改成功'})
    except Exception as e:
        db.session.rollback()
        return jsonify({'success': False, 'error': str(e)})

@app.route('/admin/api/messages/<int:message_id>', methods=['DELETE'])
@admin_required
def delete_message(message_id):
    try:
        message = Message.query.get(message_id)
        if not message:
            return jsonify({'success': False, 'error': '消息不存在'})
        
        message.is_deleted = True
        message.deleted_by = 1
        message.deleted_at = datetime.now()
        
        db.session.commit()
        
        return jsonify({'success': True, 'message': '消息删除成功'})
    except Exception as e:
        db.session.rollback()
        return jsonify({'success': False, 'error': str(e)})

@app.route('/admin/api/messages/<int:message_id>/restore', methods=['POST'])
@admin_required
def restore_message(message_id):
    try:
        message = Message.query.get(message_id)
        if not message:
            return jsonify({'success': False, 'error': '消息不存在'})
        
        message.is_deleted = False
        message.deleted_by = None
        message.deleted_at = None
        
        db.session.commit()
        
        return jsonify({'success': True, 'message': '消息恢复成功'})
    except Exception as e:
        db.session.rollback()
        return jsonify({'success': False, 'error': str(e)})

# ==================== 修改发送消息API，添加敏感词检测 ====================
@app.route('/api/messages', methods=['POST'])
def send_message_with_sensitive_detection():
    try:
        data = get_request_data()
        sender_id = data.get('sender_id')
        receiver_id = data.get('receiver_id')
        content = data.get('content')
        
        if not content or not content.strip():
            return api_response(400, '消息内容不能为空')
        
        detection_result = detect_sensitive_content(content)
        
        final_content = detection_result['modified_content']
        
        if not final_content or not final_content.strip():
            return api_response(400, '消息内容不能为空')
        
        new_message = Message(
            sender_id=sender_id,
            receiver_id=receiver_id,
            content=final_content,
            message_type=data.get('message_type', 'text')
        )
        
        if final_content != content:
            new_message.is_modified = True
            new_message.original_content = content
            new_message.modified_by = 1
        
        db.session.add(new_message)
        db.session.commit()
        
        response_data = new_message.to_dict()
        
        if final_content != content:
            response_data['warning'] = '消息包含敏感词，已自动处理'
            response_data['original_content'] = content
        
        return api_response(200, '发送成功', response_data)
    except Exception as e:
        return api_response(500, f'服务器错误: {str(e)}')

# ==================== 敏感词检测函数 ====================
def detect_sensitive_content(content):
    """
    检测敏感词并返回处理结果
    """
    try:
        sensitive_words = SensitiveWord.query.filter_by(is_active=1).all()
        
        detected_words = []
        modified_content = content
        
        print(f"🔍 开始敏感词检测，原始内容: '{content}'")
        print(f"📋 需要检查的敏感词数量: {len(sensitive_words)}")
        
        for word_obj in sensitive_words:
            if word_obj.word in content:
                sensitive_word = word_obj.word
                replacement = word_obj.replacement if word_obj.replacement is not None else '*'
                
                detected_words.append({
                    'word': sensitive_word,
                    'level': word_obj.level, 
                    'replacement': replacement
                })
                
                old_content = modified_content
                modified_content = modified_content.replace(sensitive_word, replacement)
                print(f"🔄 替换敏感词: '{sensitive_word}' -> '{replacement}' (级别: {word_obj.level})")
                print(f"   替换前: '{old_content}'")
                print(f"   替换后: '{modified_content}'")
        
        if not modified_content.strip():
            modified_content = "[消息已过滤]"
            print("💡 替换后内容为空，使用默认内容")
        
        print(f"📊 检测完成: 最终内容='{modified_content}'")
        
        return {
            'modified_content': modified_content,
            'detected_words': detected_words
        }
        
    except Exception as e:
        print(f"❌ 敏感词检测异常: {str(e)}")
        return {
            'modified_content': content,
            'detected_words': []
        }

@app.route('/admin/api/messages/stats')
@admin_required
def get_message_stats():
    try:
        total_messages = Message.query.count()
        
        today = date.today()
        today_messages = Message.query.filter(
            func.date(Message.created_at) == today
        ).count()
        
        modified_messages = Message.query.filter_by(is_modified=True).count()
        
        deleted_messages = Message.query.filter_by(is_deleted=True).count()
        
        stats = {
            'total': total_messages,
            'today': today_messages,
            'modified': modified_messages,
            'deleted': deleted_messages
        }
        
        return jsonify({'success': True, 'data': stats})
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)})

# ==================== 管理员页面路由 ====================

# 彻底删除消息（物理删除）
@app.route('/admin/api/messages/<int:message_id>/permanent', methods=['DELETE'])
@admin_required
def permanent_delete_message(message_id):
    try:
        message = Message.query.get(message_id)
        if not message:
            return jsonify({'success': False, 'error': '消息不存在'})
        
        db.session.delete(message)
        db.session.commit()
        
        return jsonify({'success': True, 'message': '消息彻底删除成功'})
    except Exception as e:
        db.session.rollback()
        return jsonify({'success': False, 'error': str(e)})

# 批量删除消息
@app.route('/admin/api/messages/batch-delete', methods=['POST'])
@admin_required
def batch_delete_messages():
    try:
        data = request.get_json()
        message_ids = data.get('message_ids', [])
        
        if not message_ids:
            return jsonify({'success': False, 'error': '请选择要删除的消息'})
        
        deleted_count = Message.query.filter(Message.id.in_(message_ids)).delete()
        db.session.commit()
        
        return jsonify({
            'success': True, 
            'message': f'成功删除 {deleted_count} 条消息',
            'deleted_count': deleted_count
        })
    except Exception as e:
        db.session.rollback()
        return jsonify({'success': False, 'error': str(e)})

# 清空所有已删除的消息
@app.route('/admin/api/messages/cleanup', methods=['POST'])
@admin_required
def cleanup_deleted_messages():
    try:
        deleted_count = Message.query.filter_by(is_deleted=True).delete()
        db.session.commit()
        
        return jsonify({
            'success': True,
            'message': f'已清空 {deleted_count} 条已删除消息',
            'deleted_count': deleted_count
        })
    except Exception as e:
        db.session.rollback()
        return jsonify({'success': False, 'error': str(e)})

@app.route('/admin/messages')
@admin_required
def admin_messages():
    return render_template('messages.html')

@app.route('/admin/sensitive-words')
@admin_required
def admin_sensitive_words():
    return render_template('sensitive_words.html')

# 获取聊天记录
@app.route('/api/messages/history')
def get_chat_history():
    try:
        user_id = request.args.get('user_id', type=int)
        friend_id = request.args.get('friend_id', type=int)
        
        messages = Message.query.filter(
            ((Message.sender_id == user_id) & (Message.receiver_id == friend_id)) |
            ((Message.sender_id == friend_id) & (Message.receiver_id == user_id))
        ).order_by(Message.created_at.asc()).all()
        
        return api_response(200, '获取成功', [msg.to_dict() for msg in messages])
    except Exception as e:
        return api_response(500, f'获取失败: {str(e)}')

# 获取聊天列表（对话列表）
@app.route('/api/messages/conversations', methods=['GET'])
def get_conversations():
    user_id = request.args.get('user_id')
    
    try:
        sent_messages = Message.query.filter_by(sender_id=user_id).all()
        received_messages = Message.query.filter_by(receiver_id=user_id).all()
        
        conversation_users = set()
        for msg in sent_messages:
            conversation_users.add(msg.receiver_id)
        for msg in received_messages:
            conversation_users.add(msg.sender_id)
        
        conversations = []
        for friend_id in conversation_users:
            last_message = Message.query.filter(
                ((Message.sender_id == user_id) & (Message.receiver_id == friend_id)) |
                ((Message.sender_id == friend_id) & (Message.receiver_id == user_id))
            ).order_by(Message.created_at.desc()).first()
            
            friend = User.query.get(friend_id)
            if friend:
                conversations.append({
                    'friend_id': friend_id,
                    'friend_info': {
                        'id': friend.id,
                        'nickname': friend.nickname,
                        'avatar': friend.avatar,
                        'department': friend.department
                    },
                    'last_message_content': last_message.content if last_message else '',
                    'last_message_time': last_message.created_at.isoformat() if last_message else None,
                    'unread_count': 0
                })
        
        return jsonify({
            'code': 200,
            'data': conversations,
            'message': '获取聊天列表成功'
        })
        
    except Exception as e:
        return jsonify({
            'code': 500,
            'data': [],
            'message': f'获取聊天列表失败: {str(e)}'
        })

# 删除聊天记录
@app.route('/api/messages/conversation', methods=['DELETE'])
def delete_conversation():
    data = request.get_json()
    user_id = data.get('user_id')
    friend_id = data.get('friend_id')
    
    try:
        deleted_count = Message.query.filter(
            ((Message.sender_id == user_id) & (Message.receiver_id == friend_id)) |
            ((Message.sender_id == friend_id) & (Message.receiver_id == user_id))
        ).delete()
        
        db.session.commit()
        
        return jsonify({
            'code': 200,
            'data': {'deleted_count': deleted_count},
            'message': '删除聊天记录成功'
        })
        
    except Exception as e:
        db.session.rollback()
        return jsonify({
            'code': 500,
            'data': None,
            'message': f'删除聊天记录失败: {str(e)}'
        })

# ==================== 缺失的 API 接口 ====================

# 用户统计 API
@app.route('/api/users/<int:user_id>/stats', methods=['GET'])
def get_user_stats(user_id):
    try:
        user = User.query.get(user_id)
        if not user:
            return api_response(404, '用户不存在')
        
        participated_count = ActivityParticipant.query.filter_by(
            user_id=user_id, status='joined'
        ).count()
        
        created_count = Activity.query.filter_by(creator_id=user_id).count()
        
        sport_records = SportRecord.query.filter_by(user_id=user_id).all()
        total_duration = sum(record.duration for record in sport_records)
        
        stats = {
            'totalActivities': participated_count,
            'totalDuration': total_duration,
            'createdActivities': created_count
        }
        
        return api_response(200, data=stats)
    except Exception as e:
        return api_response(500, f'服务器错误: {str(e)}')

# 用户活动 API
@app.route('/api/users/<int:user_id>/activities', methods=['GET'])
def get_user_activities(user_id):
    try:
        participants = ActivityParticipant.query.filter_by(
            user_id=user_id, status='joined'
        ).all()
        
        activity_ids = [p.activity_id for p in participants]
        activities = Activity.query.filter(Activity.id.in_(activity_ids)).order_by(Activity.activity_time.desc()).all()
        
        activity_list = []
        for activity in activities:
            activity_data = activity.to_dict()
            activity_data['current_participants'] = ActivityParticipant.query.filter_by(
                activity_id=activity.id, status='joined'
            ).count()
            activity_list.append(activity_data)
        
        return api_response(200, data=activity_list)
    except Exception as e:
        return api_response(500, f'服务器错误: {str(e)}')

# ==================== 活动参与者管理 API ====================

@app.route('/api/activity-participants', methods=['GET', 'POST', 'DELETE'])
def handle_activity_participants():
    if request.method == 'GET':
        return get_activity_participants_by_query()
    elif request.method == 'POST':
        return join_activity_unified()
    elif request.method == 'DELETE':
        return leave_activity_unified()

def get_activity_participants_by_query():
    try:
        activity_id = request.args.get('activity_id')
        
        print(f"=== 获取活动参与者调试 ===")
        print(f"活动ID: {activity_id}")
        
        if not activity_id:
            return api_response(400, '活动ID不能为空')
        
        participants = ActivityParticipant.query.filter_by(
            activity_id=activity_id, status='joined'
        ).all()
        
        print(f"找到 {len(participants)} 个参与者")
        
        participant_list = []
        for participant in participants:
            user = User.query.get(participant.user_id)
            if user:
                participant_list.append({
                    'id': user.id,
                    'nickname': user.nickname,
                    'avatar': user.avatar,
                    'level': user.level,
                    'department': user.department
                })
                print(f"添加参与者: {user.nickname} (ID: {user.id})")
        
        return api_response(200, data=participant_list)
    except Exception as e:
        print(f"获取参与者错误: {str(e)}")
        return api_response(500, f'服务器错误: {str(e)}')

def join_activity_unified():
    try:
        data = get_request_data()
        activity_id = data.get('activity_id')
        user_id = data.get('user_id')
        
        print(f"=== 参加活动调试（统一入口）===")
        print(f"用户 {user_id} 参加活动 {activity_id}")
        
        activity = Activity.query.get(activity_id)
        if not activity:
            return api_response(404, '活动不存在')
        
        if activity.status != 'approved':
            return api_response(400, '活动未通过审核，无法参加')
        
        existing = ActivityParticipant.query.filter_by(
            activity_id=activity_id, 
            user_id=user_id
        ).first()
        
        if existing:
            if existing.status == 'joined':
                return api_response(400, '您已参加此活动')
            elif existing.status == 'cancelled':
                existing.status = 'joined'
                print(f"重新激活已取消的记录，不增加计数")
                db.session.commit()
                return api_response(200, '重新参加成功')
        
        current_participants = ActivityParticipant.query.filter_by(
            activity_id=activity_id, status='joined'
        ).count()
        if current_participants >= activity.max_participants:
            return api_response(400, '活动人数已满')
        
        new_participant = ActivityParticipant(
            activity_id=activity_id,
            user_id=user_id,
            status='joined'
        )
        db.session.add(new_participant)
        
        print("创建新参与记录，不直接更新用户计数")
        
        db.session.commit()
        
        return api_response(200, '报名成功')
    except Exception as e:
        db.session.rollback()
        print(f"错误: {str(e)}")
        return api_response(500, f'服务器错误: {str(e)}')

def leave_activity_unified():
    try:
        data = get_request_data()
        activity_id = data.get('activity_id')
        user_id = data.get('user_id')
        
        print(f"=== 退出活动调试（统一入口）===")
        print(f"用户 {user_id} 退出活动 {activity_id}")
        
        participant = ActivityParticipant.query.filter_by(
            activity_id=activity_id, 
            user_id=user_id,
            status='joined'
        ).first()
        
        if not participant:
            return api_response(400, '您未参加此活动')
        
        participant.status = 'cancelled'
        
        db.session.commit()
        return api_response(200, '已退出活动')
        
    except Exception as e:
        db.session.rollback()
        print(f"退出活动错误: {str(e)}")
        return api_response(500, f'服务器错误: {str(e)}')

# 好友排行榜 API
@app.route('/api/rankings/friends', methods=['GET'])
def get_friends_rankings():
    try:
        rankings = []
        return api_response(200, data=rankings)
    except Exception as e:
        return api_response(500, f'服务器错误: {str(e)}')

# ==================== 消息提醒 API ====================
@app.route('/api/notifications', methods=['GET'])
def get_notifications():
    try:
        user_id = request.args.get('user_id')
        
        if not user_id:
            return api_response(400, '用户ID不能为空')
        
        system_messages = Message.query.filter_by(
            receiver_id=user_id,
            message_type='system'
        ).order_by(Message.created_at.desc()).limit(20).all()
        
        friend_requests = Friendship.query.filter_by(
            friend_id=user_id,
            status='pending'
        ).all()
        
        notifications = []
        
        for msg in system_messages:
            notifications.append({
                'id': msg.id,
                'type': 'system',
                'title': '系统通知',
                'content': msg.content,
                'time': msg.created_at.strftime('%Y-%m-%d %H:%M:%S'),
                'is_read': msg.is_read
            })
        
        for request in friend_requests:
            user = User.query.get(request.user_id)
            if user:
                notifications.append({
                    'id': request.id,
                    'type': 'friend_request',
                    'title': '好友请求',
                    'content': f'{user.nickname} 请求添加您为好友',
                    'time': request.created_at.strftime('%Y-%m-%d %H:%M:%S'),
                    'sender_info': user.to_dict(),
                    'status': request.status
                })
        
        return api_response(200, data=notifications)
    except Exception as e:
        return api_response(500, f'服务器错误: {str(e)}')

@app.route('/api/notifications/<int:notification_id>/read', methods=['POST'])
def mark_notification_read(notification_id):
    try:
        notification = Message.query.get(notification_id)
        if notification:
            notification.is_read = True
            db.session.commit()
        
        return api_response(200, '标记已读成功')
    except Exception as e:
        return api_response(500, f'服务器错误: {str(e)}')
    
# 获取用户信息接口
@app.route('/api/users/<int:user_id>/profile', methods=['GET'])
def get_user_profile(user_id):
    user = User.query.get(user_id)
    if not user:
        return jsonify({'code': 404, 'message': '用户不存在'})
    
    return jsonify({
        'code': 200,
        'data': {
            'id': user.id,
            'nickname': user.nickname,
            'avatar': user.avatar,
            'skilled_sport': user.skilled_sport,
            'level': user.level,
            'department': user.department,
            'total_sport_duration': user.total_sport_duration,
            'total_activities': user.total_activities
        }
    })

@app.route('/api/users/<int:user_id>', methods=['GET'])
def get_user_by_id(user_id):
    user = User.query.get(user_id)
    if user:
        return jsonify({
            'code': 200,
            'data': {
                'id': user.id,
                'username': user.username,
                'nickname': user.nickname,
                'avatar': user.avatar,
                'skilled_sport': user.skilled_sport,
                'level': user.level,
                'department': user.department,
                'total_sport_duration': user.total_sport_duration,
                'total_activities': user.total_activities
            }
        })
    else:
        return jsonify({'code': 404, 'message': '用户不存在'})

# 用户搜索 API
@app.route('/api/users/search', methods=['GET'])
def search_users():
    try:
        keyword = request.args.get('keyword')
        
        if not keyword:
            return api_response(400, '搜索关键词不能为空')
        
        users = User.query.filter(
            or_(
                User.username.contains(keyword),
                User.nickname.contains(keyword)
            )
        ).limit(10).all()
        
        if users:
            return api_response(200, data=users[0].to_dict())
        else:
            return api_response(404, '用户不存在')
    except Exception as e:
        return api_response(500, f'服务器错误: {str(e)}')

if __name__ == '__main__':
    app.run(host='0.0.0.0', port=5000, debug=True)