import os

class Config:
    # 数据库配置 - 修改为你的实际数据库信息
    SQLALCHEMY_DATABASE_URI = os.environ.get('DATABASE_URL') or \
        'mysql+pymysql://root:123456@localhost/campus_sport'
    SQLALCHEMY_TRACK_MODIFICATIONS = False
    SQLALCHEMY_ECHO = True  # 开发时开启可以看到SQL语句
    
    # 会话配置
    SECRET_KEY = os.environ.get('SECRET_KEY') or 'your-secret-key-123'