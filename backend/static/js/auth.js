document.addEventListener('DOMContentLoaded', function() {
    const loginForm = document.getElementById('loginForm');
    const usernameInput = document.getElementById('username');
    const passwordInput = document.getElementById('password');
    const submitBtn = loginForm.querySelector('button[type="submit"]');
    const alertBox = document.createElement('div');
    
    // 创建警告框
    alertBox.className = 'alert';
    loginForm.insertBefore(alertBox, loginForm.firstChild);
    
    // 输入框焦点效果
    const inputs = document.querySelectorAll('.form-control');
    inputs.forEach(input => {
        input.addEventListener('focus', function() {
            this.parentElement.classList.add('focused');
        });
        
        input.addEventListener('blur', function() {
            if (!this.value) {
                this.parentElement.classList.remove('focused');
            }
        });
    });
    
    // 表单提交处理
    loginForm.addEventListener('submit', async function(e) {
        e.preventDefault();
        
        const username = usernameInput.value.trim();
        const password = passwordInput.value.trim();
        
        // 清除之前的错误状态
        clearErrors();
        hideAlert();
        
        // 验证输入
        if (!validateInputs(username, password)) {
            return;
        }
        
        // 显示加载状态
        setLoadingState(true);
        
        try {
            const response = await fetch('/admin/login', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/x-www-form-urlencoded',
                },
                body: new URLSearchParams({
                    'username': username,
                    'password': password
                })
            });
            
            const data = await response.json();
            
            if (data.success) {
                showAlert('登录成功！正在跳转...', 'success');
                setTimeout(() => {
                    window.location.href = '/admin/dashboard';
                }, 1000);
            } else {
                showAlert(data.message || '登录失败，请检查用户名和密码', 'error');
                shakeForm();
            }
        } catch (error) {
            console.error('登录错误:', error);
            showAlert('网络错误，请检查连接后重试', 'error');
        } finally {
            setLoadingState(false);
        }
    });
    
    // 输入验证
    function validateInputs(username, password) {
        if (!username) {
            showError(usernameInput, '请输入用户名');
            return false;
        }
        
        if (!password) {
            showError(passwordInput, '请输入密码');
            return false;
        }
        
        if (username.length < 3) {
            showError(usernameInput, '用户名至少3个字符');
            return false;
        }
        
        if (password.length < 6) {
            showError(passwordInput, '密码至少6个字符');
            return false;
        }
        
        return true;
    }
    
    // 显示错误提示
    function showError(input, message) {
        const formGroup = input.parentElement;
        formGroup.classList.add('error');
        
        // 移除旧的错误提示
        const existingError = formGroup.querySelector('.error-message');
        if (existingError) {
            existingError.remove();
        }
        
        // 添加新的错误提示
        const errorElement = document.createElement('div');
        errorElement.className = 'error-message';
        errorElement.style.cssText = `
            color: #e74c3c;
            font-size: 12px;
            margin-top: 5px;
        `;
        errorElement.textContent = message;
        formGroup.appendChild(errorElement);
        
        // 输入框错误样式
        input.style.borderColor = '#e74c3c';
    }
    
    // 清除错误状态
    function clearErrors() {
        document.querySelectorAll('.form-group').forEach(group => {
            group.classList.remove('error');
            const errorMessage = group.querySelector('.error-message');
            if (errorMessage) {
                errorMessage.remove();
            }
        });
        
        inputs.forEach(input => {
            input.style.borderColor = '';
        });
    }
    
    // 显示警告信息
    function showAlert(message, type) {
        alertBox.textContent = message;
        alertBox.className = `alert alert-${type}`;
        alertBox.style.display = 'block';
        
        // 自动隐藏成功消息
        if (type === 'success') {
            setTimeout(() => {
                alertBox.style.display = 'none';
            }, 3000);
        }
    }
    
    // 隐藏警告信息
    function hideAlert() {
        alertBox.style.display = 'none';
    }
    
    // 设置加载状态
    function setLoadingState(loading) {
        if (loading) {
            submitBtn.disabled = true;
            submitBtn.innerHTML = '<div class="loading-spinner"></div>登录中...';
        } else {
            submitBtn.disabled = false;
            submitBtn.textContent = '登录';
        }
    }
    
    // 表单抖动效果
    function shakeForm() {
        loginForm.style.transform = 'translateX(0)';
        loginForm.offsetHeight; // 触发重绘
        
        loginForm.style.transition = 'transform 0.3s ease';
        loginForm.style.transform = 'translateX(-10px)';
        
        setTimeout(() => {
            loginForm.style.transform = 'translateX(10px)';
        }, 100);
        
        setTimeout(() => {
            loginForm.style.transform = 'translateX(-5px)';
        }, 200);
        
        setTimeout(() => {
            loginForm.style.transform = 'translateX(5px)';
        }, 300);
        
        setTimeout(() => {
            loginForm.style.transform = 'translateX(0)';
        }, 400);
    }
    
    // 回车键提交
    document.addEventListener('keypress', function(e) {
        if (e.key === 'Enter' && (e.target === usernameInput || e.target === passwordInput)) {
            loginForm.dispatchEvent(new Event('submit'));
        }
    });
    
    // 自动聚焦用户名输入框
    usernameInput.focus();
    
    // 演示账号快速填充（仅开发环境）
    if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
        const demoAccounts = [
            { username: 'admin', password: 'admin123', label: '超级管理员' },
            { username: 'manager', password: 'manager123', label: '普通管理员' }
        ];
        
        const demoSelector = document.createElement('div');
        demoSelector.style.cssText = `
            margin-top: 15px;
            text-align: center;
        `;
        
        demoSelector.innerHTML = `
            <small style="color: #7f8c8d; display: block; margin-bottom: 8px;">快速测试账号：</small>
            <div style="display: flex; gap: 10px; justify-content: center;">
                ${demoAccounts.map(account => `
                    <button type="button" class="btn-demo" 
                            data-username="${account.username}" 
                            data-password="${account.password}"
                            style="padding: 6px 12px; border: 1px solid #ddd; border-radius: 5px; background: #f8f9fa; cursor: pointer; font-size: 12px;">
                        ${account.label}
                    </button>
                `).join('')}
            </div>
        `;
        
        loginForm.appendChild(demoSelector);
        
        // 快速填充事件
        document.querySelectorAll('.btn-demo').forEach(btn => {
            btn.addEventListener('click', function() {
                usernameInput.value = this.dataset.username;
                passwordInput.value = this.dataset.password;
                usernameInput.focus();
            });
        });
    }
});