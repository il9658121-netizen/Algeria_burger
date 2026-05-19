import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import { fileURLToPath } from "url";
import multer from "multer";
import fs from "fs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Ensure uploads directory exists
const uploadsDir = path.join(process.cwd(), 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

// Multer configuration
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadsDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    cb(null, uniqueSuffix + path.extname(file.originalname));
  },
});

const upload = multer({ storage });

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // Serve uploads statically
  app.use('/uploads', express.static(uploadsDir));

  // Simple API health check
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok" });
  });

  // Upload endpoint
  app.post("/api/upload", upload.single('file'), (req, res) => {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }
    const url = `/uploads/${req.file.filename}`;
    res.json({ url });
  });

  // Multiple uploads endpoint
  app.post("/api/upload-multiple", upload.array('files', 10), (req, res) => {
    const files = req.files as Express.Multer.File[];
    if (!files || files.length === 0) {
      return res.status(400).json({ error: 'No files uploaded' });
    }
    const urls = files.map(file => `/uploads/${file.filename}`);
    res.json({ urls });
  });

  // ===== Restaurant Management Endpoints =====

  // Mock database for tables and orders (in production, use Firebase)
  const tables = new Map([
    ['1', { id: '1', tableNumber: 1, status: 'free' }],
    ['2', { id: '2', tableNumber: 2, status: 'free' }],
    ['3', { id: '3', tableNumber: 3, status: 'free' }],
    ['4', { id: '4', tableNumber: 4, status: 'free' }],
    ['5', { id: '5', tableNumber: 5, status: 'free' }],
    ['6', { id: '6', tableNumber: 6, status: 'free' }],
  ]);

  const orders = new Map();

  // Get all tables
  app.get("/api/tables", (req, res) => {
    try {
      const tableList = Array.from(tables.values()).sort((a, b) => a.tableNumber - b.tableNumber);
      res.json(tableList);
    } catch (error) {
      res.status(500).json({ error: 'Failed to fetch tables' });
    }
  });

  // Get table status
  app.get("/api/tables/:id", (req, res) => {
    try {
      const table = tables.get(req.params.id);
      if (!table) {
        return res.status(404).json({ error: 'Table not found' });
      }
      res.json(table);
    } catch (error) {
      res.status(500).json({ error: 'Failed to fetch table' });
    }
  });

  // Update table status
  app.put("/api/tables/:id", (req, res) => {
    try {
      const table = tables.get(req.params.id);
      if (!table) {
        return res.status(404).json({ error: 'Table not found' });
      }
      const { status } = req.body;
      if (!['free', 'occupied'].includes(status)) {
        return res.status(400).json({ error: 'Invalid status' });
      }
      table.status = status;
      tables.set(req.params.id, table);
      res.json(table);
    } catch (error) {
      res.status(500).json({ error: 'Failed to update table' });
    }
  });

  // Create order
  app.post("/api/orders", (req, res) => {
    try {
      const { customerName, items, totalPrice, orderType, tableNumber, customerPhone, address, paymentMethod } = req.body;
      
      if (!customerName || !items || !totalPrice || !orderType || !paymentMethod) {
        return res.status(400).json({ error: 'Missing required fields' });
      }

      if (orderType === 'dine-in' && !tableNumber) {
        return res.status(400).json({ error: 'Table number required for dine-in orders' });
      }

      if (orderType === 'takeaway' && !customerPhone) {
        return res.status(400).json({ error: 'Phone number required for takeaway orders' });
      }

      if (orderType === 'takeaway' && !address) {
        return res.status(400).json({ error: 'Address required for takeaway orders' });
      }

      const orderId = Date.now().toString();
      const order = {
        id: orderId,
        customerName,
        items,
        totalPrice,
        orderType,
        tableNumber: orderType === 'dine-in' ? tableNumber : undefined,
        customerPhone: orderType === 'takeaway' ? customerPhone : undefined,
        address: orderType === 'takeaway' ? address : undefined,
        paymentMethod,
        paymentStatus: 'pending',
        status: 'pending',
        createdAt: new Date().toISOString(),
      };

      orders.set(orderId, order);

      // Update table status if dine-in
      if (orderType === 'dine-in' && tableNumber) {
        const table = Array.from(tables.values()).find(t => t.tableNumber === tableNumber);
        if (table && table.id) {
          table.status = 'occupied';
          tables.set(table.id, table);
        }
      }

      res.status(201).json(order);
    } catch (error) {
      res.status(500).json({ error: 'Failed to create order' });
    }
  });

  // Get orders
  app.get("/api/orders", (req, res) => {
    try {
      const orderList = Array.from(orders.values());
      res.json(orderList);
    } catch (error) {
      res.status(500).json({ error: 'Failed to fetch orders' });
    }
  });

  // Get order by ID
  app.get("/api/orders/:id", (req, res) => {
    try {
      const order = orders.get(req.params.id);
      if (!order) {
        return res.status(404).json({ error: 'Order not found' });
      }
      res.json(order);
    } catch (error) {
      res.status(500).json({ error: 'Failed to fetch order' });
    }
  });

  // Process payment
  app.post("/api/orders/:id/payment", (req, res) => {
    try {
      const order = orders.get(req.params.id);
      if (!order) {
        return res.status(404).json({ error: 'Order not found' });
      }

      const { paymentMethod } = req.body;
      if (!['cash', 'gold-card'].includes(paymentMethod)) {
        return res.status(400).json({ error: 'Invalid payment method' });
      }

      // Simulate payment processing
      order.paymentStatus = 'completed';
      order.paymentMethod = paymentMethod;
      order.status = 'preparing';
      orders.set(req.params.id, order);

      res.json({ success: true, order });
    } catch (error) {
      res.status(500).json({ error: 'Payment processing failed' });
    }
  });

  // Update order status
  app.put("/api/orders/:id", (req, res) => {
    try {
      const order = orders.get(req.params.id);
      if (!order) {
        return res.status(404).json({ error: 'Order not found' });
      }

      const { status } = req.body;
      if (!['pending', 'preparing', 'completed', 'cancelled'].includes(status)) {
        return res.status(400).json({ error: 'Invalid status' });
      }

      order.status = status;

      // Free up table when order is completed
      if (status === 'completed' && order.tableNumber) {
        const table = Array.from(tables.values()).find(t => t.tableNumber === order.tableNumber);
        if (table && table.id) {
          table.status = 'free';
          tables.set(table.id, table);
        }
      }

      orders.set(req.params.id, order);
      res.json(order);
    } catch (error) {
      res.status(500).json({ error: 'Failed to update order' });
    }
  });

  // ===== End Restaurant Management Endpoints =====

  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
