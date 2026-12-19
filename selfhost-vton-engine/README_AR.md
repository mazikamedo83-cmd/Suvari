# محرك SUVARI AI Virtual Try-On المستضاف ذاتيًا (FASHN VTON v1.5)

> **مهم جدًا:** هذا المحرك **مستقل تمامًا** ومصمّم للعمل على **جهاز أو سيرفر محلي يحتوي على كرت شاشة NVIDIA (GPU)**. لا تحاول تشغيله على استضافة المتجر الحالية (4 جيجا رام بدون GPU).

---

## 1) مراجعة التراخيص (مهم قبل التشغيل التجاري)

| المكوّن | الترخيص | الاستخدام التجاري |
| --- | --- | --- |
| `fashn-vton-1.5` (الكود والأوزان الأساسية) | **Apache-2.0** | مسموح |
| `DWPose` (تقدير الوضعية) | **Apache-2.0** | مسموح |
| `YOLOX` (`yolox_l.onnx`) | **Apache-2.0** | مسموح |
| `fashn-human-parser` (SegFormer-B4) | **NVIDIA Source Code License** | **غير تجاري (للبحث والتقييم فقط)** |

> **تحذير قانوني:** رغم أن النموذج الأساسي `fashn-vton-1.5` مرخص بـ **Apache-2.0**، فإن التبعية التلقائية **`fashn-human-parser`** ترث **NVIDIA Source Code License** (المخصص للبحث والتقييم غير التجاري). قبل الإطلاق التجاري الكامل للجمهور، راجع شروط الترخيص أو استبدل وحدة التقطيع (human parser) ببديل مرخص تجاريًا.

---

## 2) متطلبات الجهاز الفعلية

- **كرت الشاشة (GPU):** NVIDIA بذاكرة **8 – 12 جيجا VRAM موصى بها** (الحد الأدنى العملي ~6–8 جيجا).
- **الرام (RAM):** **16 جيجا موصى بها** (الحد الأدنى 8 جيجا).
- **المساحة التخزينية:** **10 – 15 جيجا فارغة** (أوزان النموذج ~2 جيجا + PyTorch/CUDA).
- **النظام:** Linux أو Windows 10/11 مع WSL2 + تعريفات CUDA.
- **البايثون:** Python 3.10 إلى 3.12.

---

## 3) خطوات التشغيل على جهازك المحلي (صفر تكلفة API)

```bash
# 1. استنساخ مستودع النموذج الرسمي وتحميل الأوزان (~2 جيجا)
git clone https://github.com/fashn-AI/fashn-vton-1.5.git
cd fashn-vton-1.5
python3 -m venv .venv
source .venv/bin/activate
pip install -e .
python3 scripts/download_weights.py --weights-dir ../selfhost-vton-engine/weights

# 2. تثبيت متطلبات خادم FastAPI المستقل
cd ../selfhost-vton-engine
pip install -r requirements.txt

# 3. إنشاء مفتاح سري قوي للمحرك (لا تضعه في Frontend أبداً)
export VTON_SELFHOST_TOKEN="$(openssl rand -hex 32)"
echo "Your engine token: $VTON_SELFHOST_TOKEN"

# 4. تشغيل المحرك محلياً على 127.0.0.1:8010
bash start.sh
```

### أو عبر Docker Compose (بوجود NVIDIA Container Toolkit)
```bash
export VTON_SELFHOST_TOKEN="$(openssl rand -hex 32)"
docker compose up --build -d
```

---

## 4) ربط المحرك المحلي بمتجر SUVARI بأمان

1. **إذا كان المتجر والمحرك على نفس الشبكة/الجهاز:**
   ```env
   VTON_SELFHOST_URL=http://127.0.0.1:8010
   VTON_SELFHOST_TOKEN=<نفس التوكن السري>
   ```
2. **إذا كان المتجر مستضافًا سحابيًا (Cloud Run) والمحرك على جهازك المحلي:**
   اربط جهازك بنفق **HTTPS** آمن (مثل Cloudflare Tunnel المجاني `cloudflared tunnel --url http://127.0.0.1:8010`) ثم أضف الرابط في **إعدادات الأسرار بالخادم فقط (Server Environment Variables)**:
   ```env
   VTON_SELFHOST_URL=https://your-tunnel-url.trycloudflare.com
   VTON_SELFHOST_TOKEN=<نفس التوكن السري>
   ```
   *(لا تضع أي توكن أو رابط سري في واجهة المتصفح.)*

---

## 5) الخصوصية والاحتفاظ بالصور

- لا يتم تسجيل صور العملاء أو بياناتهم في ملفات Logs.
- تُعالَج الصور في الذاكرة ويتم إغلاقها وتنظيفها فور انتهاء الطلب (`finally`).
- تُزال بيانات **EXIF** من الصورة الناتجة قبل إرسالها للعميل.
- يحتفظ خادم المتجر بالنتيجة مؤقتًا في الذاكرة فقط بحد أقصى حسب إعداد **ساعات الاحتفاظ**، ويمكن للعميل حذفها فورًا بزر **"حذف صورتي والنتيجة"**.
- المحرك يقبل **طلبًا واحدًا متزامنًا** على كرت الشاشة لتجنب امتلاء الذاكرة (`VRAM OOM`).
