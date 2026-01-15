from flask_sqlalchemy import SQLAlchemy
from models import db

def init_db(app):
    """初始化数据库"""
    db.init_app(app)
    
    with app.app_context():
        # 创建所有表
        db.create_all()
        
        # 创建默认管理员用户（如果不存在）
        from models import User
        admin_user = User.query.filter_by(username='admin').first()
        if not admin_user:
            admin_user = User(
                username='admin',
                password='admin123',  # 实际项目中应该使用哈希密码
                role='admin'
            )
            db.session.add(admin_user)
            db.session.commit()
            print("默认管理员用户已创建: admin/admin123")