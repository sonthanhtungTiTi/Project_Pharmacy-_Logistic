/**
 * app.js — Express app tách riêng để phục vụ Jest + Supertest
 * KHÔNG có mongoose.connect() và server.listen() ở đây.
 * index.js sẽ require('./app') rồi tự .listen()
 */

const express = require('express')
const cors = require('cors')
const helmet = require('helmet')
const compression = require('compression')
const http = require('http')
const { Server } = require('socket.io')

const clientRoutes = require('./src/routes/client')
const adminRoutes  = require('./src/routes/admin')
const { errorHandler } = require('./src/middleware/errorHandler')

const app = express()

// Tạo HTTP server và gắn Socket.IO (mock, không listen)
const server = http.createServer(app)
const io = new Server(server, { cors: { origin: '*' } })
app.set('io', io)
app.set('onlineUsers', new Map())

// Middleware
app.use(helmet({ crossOriginEmbedderPolicy: false, contentSecurityPolicy: false }))
app.use(compression())
app.use(cors())
app.use(express.json({ limit: '10mb' }))
app.use(express.urlencoded({ extended: true }))

// Routes
app.use('/api/client', clientRoutes)
app.use('/api/admin',  adminRoutes)

// 404
app.use((req, res) => {
  res.status(404).json({ success: false, message: `Route ${req.method} ${req.originalUrl} not found` })
})

// Error handler
app.use(errorHandler)

module.exports = app
