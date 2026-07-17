#!/bin/bash

# =========================================================
# سكربت إعدادات جدار الحماية (Firewall) لمشروع المتجر
# يعتمد على UFW (Uncomplicated Firewall) لسهولة الاستخدام
# =========================================================

set -e

APP_PORT=8081          # منفذ تطبيق Node.js (كما هو محدد في index.js و Dockerfile)
DB_PORT=27017          # منفذ قاعدة بيانات MongoDB
SSH_PORT=22            # منفذ الاتصال عن بعد بالسيرفر

# التأكد من أن السكربت يعمل بصلاحيات root
if [ "$EUID" -ne 0 ]; then
    echo "خطأ: يجب تشغيل هذا السكربت بصلاحيات root (استخدم sudo)."
    exit 1
fi

# التأكد من تثبيت UFW، وتثبيته تلقائياً إن لم يكن موجوداً
if ! command -v ufw &> /dev/null; then
    echo "UFW غير مثبت، جاري تثبيته الآن..."
    apt-get update -y
    apt-get install -y ufw
fi

echo "بدء إعداد جدار الحماية..."

# السياسات الافتراضية: رفض كل الطلبات الواردة، والسماح بكل الطلبات الصادرة
ufw default deny incoming
ufw default allow outgoing

# السماح بالاتصال عن بعد (SSH) لعدم فقدان الوصول للسيرفر
ufw allow "$SSH_PORT"/tcp comment 'SSH access'

# السماح بمنفذ تطبيق المتجر فقط ليكون متاحاً للمستخدمين
ufw allow "$APP_PORT"/tcp comment 'Node.js app'

# منفذ قاعدة البيانات MongoDB يبقى مخصصاً للاتصال المحلي فقط
# ولا يتم فتحه على الشبكة الخارجية حفاظاً على أمان البيانات
ufw deny "$DB_PORT"/tcp comment 'Block external MongoDB access'
ufw allow from 127.0.0.1 to any port "$DB_PORT" comment 'Allow local MongoDB access'

# تفعيل جدار الحماية دون طلب تأكيد يدوي
ufw --force enable

echo "تم تفعيل جدار الحماية بنجاح، وهذه هي الحالة الحالية:"
ufw status verbose
