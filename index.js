const express = require("express");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const path = require("path");
const mongoose = require("mongoose");

const app = express();
const port = process.env.PORT || 8081;

// الاتصال بقاعدة بيانات MongoDB
const dbURI = process.env.MONGO_URI || "mongodb://localhost:27017/matjar_db";
mongoose.connect(dbURI)
    .then(() => console.log("تم الاتصال بقاعدة بيانات MongoDB بنجاح!"))
    .catch(err => console.error("خطأ في الاتصال بقاعدة البيانات:", err));

// تفعيل جدار الحماية وقراءة الـ JSON
app.use(helmet({
    contentSecurityPolicy: false 
}));
app.use(express.json()); 
app.use(express.static(path.join(__dirname, 'public')));

// محدد الطلبات (جدار الحماية من هجمات DoS)
const limiter = rateLimit({
    windowMs: 15 * 60 * 1000, 
    max: 100, 
    message: "تخطيت الحد المسموح به من الطلبات، يرجى المحاولة لاحقاً."
});
app.use(limiter);

// هيكل البيانات (Mongoose Schemas)
const productSchema = new mongoose.Schema({
    name: String,
    category: String,
    price: Number,
    image: String
});
const Product = mongoose.model("Product", productSchema);

const cartSchema = new mongoose.Schema({
    productId: { type: mongoose.Schema.Types.ObjectId, ref: "Product" },
    quantity: Number
});
const Cart = mongoose.model("Cart", cartSchema);

const orderSchema = new mongoose.Schema({
    items: [{
        product: { type: mongoose.Schema.Types.ObjectId, ref: "Product" },
        quantity: Number
    }],
    date: { type: Date, default: Date.now }
});
const Order = mongoose.model("Order", orderSchema);

// دالة زراعة المنتجات الذكية - تحافظ على الثبات وتمنع تصفير المعرفات وفقدان أسماء المنتجات
async function seedProducts() {
    const count = await Product.countDocuments();
    
    // يحقن المنتجات فقط إذا كانت قاعدة البيانات فارغة تماماً
    if (count === 0) {
        await Product.create([
            // فئة: أثاث ومكتب
            { 
                name: "طاولة خشبية مستدامة", 
                category: "أثاث", 
                price: 150, 
                image: "https://images.unsplash.com/photo-1544207240-8b1025eb7a6c?w=600&auto=format&fit=crop&q=80" 
            },
            { 
                name: "كرسي مكتب مريح", 
                category: "أثاث", 
                price: 85, 
                image: "https://images.unsplash.com/photo-1505797149-43b0069ec26b?w=600&auto=format&fit=crop&q=80" 
            },
            { 
                name: "خزانة كتب خشبية", 
                category: "أثاث", 
                price: 195, 
                image: "https://images.unsplash.com/photo-1594620302200-9a762244a156?w=600&auto=format&fit=crop&q=80" 
            },
            
            // فئة: أنظمة إضاءة
            { 
                name: "مصباح مكتبي ذكي", 
                category: "إضاءة", 
                price: 45, 
                image: "https://images.unsplash.com/photo-1513506003901-1e6a229e2d15?w=600&auto=format&fit=crop&q=80" 
            },
            { 
                name: "إضاءة سقف خيزران", 
                category: "إضاءة", 
                price: 65, 
                image: "https://images.unsplash.com/photo-1540932239986-30128078f3c5?w=600&auto=format&fit=crop&q=80" 
            },
            
            // فئة: نباتات زينة بيئية
            { 
                name: "نبتة تين المونستيرا", 
                category: "نباتات", 
                price: 25, 
                image: "https://images.unsplash.com/photo-1614594975525-e45190c55d0b?w=600&auto=format&fit=crop&q=80" 
            },
            { 
                name: "مجموعة نباتات صبار صغيرة", 
                category: "نباتات", 
                price: 18, 
                image: "https://images.unsplash.com/photo-1545241047-6083a3684587?w=600&auto=format&fit=crop&q=80" 
            },
            
            // فئة: أدوات مكتبية
            { 
                name: "دفتر ملاحظات من ورق معاد تدويره", 
                category: "أدوات مكتبية", 
                price: 12, 
                image: "https://images.unsplash.com/photo-1531346878377-a5be20888e57?w=600&auto=format&fit=crop&q=80" 
            },
            { 
                name: "منظم مكتب خشبي متكامل", 
                category: "أدوات مكتبية", 
                price: 35, 
                image: "https://images.unsplash.com/photo-1493934558415-9d19f0b2b4d2?w=600&auto=format&fit=crop&q=80" 
            }
        ]);
        console.log("تمت زراعة المنتجات لأول مرة بنجاح.");
    } else {
        console.log(`تم العثور على ${count} منتج في قاعدة البيانات. تم تخطي إعادة الحقن للحفاظ على سلامة المعرفات وأسماء المنتجات بالفواتير.`);
    }
}
seedProducts();

// مسارات الـ API
app.get("/api/products", async (req, res) => {
    const { search, category } = req.query;
    let query = {};
    if (search) query.name = { $regex: search, $options: "i" };
    if (category) query.category = category;
    const filteredProducts = await Product.find(query);
    res.json(filteredProducts);
});

app.post("/api/cart", async (req, res) => {
    const { productId } = req.body;
    if (!mongoose.Types.ObjectId.isValid(productId)) return res.status(400).json({ error: "معرف غير صالح" });

    let cartItem = await Cart.findOne({ productId });
    if (cartItem) {
        cartItem.quantity += 1;
        await cartItem.save();
    } else {
        await Cart.create({ productId, quantity: 1 });
    }

    const currentCart = await Cart.find().populate("productId");
    res.status(201).json({ cart: currentCart.map(i => ({ product: i.productId, quantity: i.quantity })) });
});

app.delete("/api/cart", async (req, res) => {
    const { productId } = req.body;
    let cartItem = await Cart.findOne({ productId });
    if (!cartItem) return res.status(404).json({ error: "غير موجود بالسلة" });

    if (cartItem.quantity > 1) {
        cartItem.quantity -= 1;
        await cartItem.save();
    } else {
        await Cart.deleteOne({ productId });
    }

    const currentCart = await Cart.find().populate("productId");
    res.json({ cart: currentCart.map(i => ({ product: i.productId, quantity: i.quantity })) });
});

app.get("/api/cart", async (req, res) => {
    const currentCart = await Cart.find().populate("productId");
    res.json(currentCart.map(i => ({ product: i.productId, quantity: i.quantity })));
});

app.post("/api/orders", async (req, res) => {
    const currentCart = await Cart.find();
    if (currentCart.length === 0) return res.status(400).json({ error: "السلة فارغة" });

    const items = currentCart.map(i => ({ product: i.productId, quantity: i.quantity }));
    await Order.create({ items });
    await Cart.deleteMany({}); 
    res.status(201).json({ message: "تم إتمام الطلب بنجاح، وحفظ الفاتورة في قاعدة البيانات!" });
});

// جلب وتمرير كافة بيانات المنتجات المربوطة لتعرض بشكل مقروء ومفهوم للبشر
app.get("/api/orders", async (req, res) => {
    try {
        const allOrders = await Order.find().populate("items.product");
        res.json(allOrders);
    } catch (err) {
        res.status(500).json({ error: "خطأ أثناء جلب الطلبات من قاعدة البيانات" });
    }
});

app.listen(port, () => {
    console.log(`Server is listening on port ${port}`);
});