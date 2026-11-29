/**
 * Contact & Messages Management Routes Module
 * Handles public contact form submissions with anti-spam rate limiting,
 * optional SMTP email notifications via Nodemailer, and administrative
 * message lifecycle actions (list, mark read, delete).
 */
const express = require('express');
const router = express.Router();
const { requireAuth, contactRateLimiter } = require('../middleware/auth');
const { CONTENT_FILE, readJsonFile, writeJsonFile } = require('../config');

// Safe optional import of nodemailer
let nodemailer = null;
try {
  nodemailer = require('nodemailer');
} catch (_) {
  // Gracefully handles environment where nodemailer is still being installed
}

/**
 * Helper to validate email structure
 */
function isValidEmail(email) {
  const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return re.test(String(email).toLowerCase());
}

/**
 * Optional SMTP Email Dispatcher
 * Silently skips if SMTP credentials are not set in environment variables.
 */
async function sendEmailNotification(message) {
  const { SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASS, CONTACT_RECEIVER_EMAIL } = process.env;

  if (!nodemailer || !SMTP_HOST || !SMTP_USER || !SMTP_PASS) {
    return; // Silently skip if SMTP is unconfigured
  }

  try {
    const transporter = nodemailer.createTransport({
      host: SMTP_HOST,
      port: parseInt(SMTP_PORT || '587', 10),
      secure: SMTP_SECURE === 'true' || SMTP_PORT === '465',
      auth: {
        user: SMTP_USER,
        pass: SMTP_PASS
      }
    });

    const receiver = CONTACT_RECEIVER_EMAIL || SMTP_USER;

    await transporter.sendMail({
      from: `"Portfolio Contact Form" <${SMTP_USER}>`,
      to: receiver,
      replyTo: message.email,
      subject: `New Portfolio Message from ${message.name}`,
      text: `Name: ${message.name}\nEmail: ${message.email}\nDate: ${message.date}\n\nMessage:\n${message.message}`,
      html: `
        <h3>New Contact Message</h3>
        <p><strong>Name:</strong> ${message.name}</p>
        <p><strong>Email:</strong> <a href="mailto:${message.email}">${message.email}</a></p>
        <p><strong>Date:</strong> ${message.date}</p>
        <hr/>
        <p><strong>Message:</strong></p>
        <p style="white-space: pre-wrap;">${message.message}</p>
      `
    });
  } catch (err) {
    console.warn('[SMTP Warning] Failed sending email notification:', err.message);
  }
}

/**
 * POST /api/contact
 * Public endpoint: Validates user input, stores message in content.json, and triggers optional email.
 */
router.post('/', contactRateLimiter, async (req, res) => {
  try {
    const { name, email, subject, message } = req.body;

    // Strict validation
    if (!name || typeof name !== 'string' || name.trim().length < 2) {
      return res.status(400).json({ error: 'Please provide a valid name (at least 2 characters).' });
    }
    if (!email || typeof email !== 'string' || !isValidEmail(email.trim())) {
      return res.status(400).json({ error: 'Please provide a valid email address.' });
    }
    if (!message || typeof message !== 'string' || message.trim().length < 5) {
      return res.status(400).json({ error: 'Message must be at least 5 characters long.' });
    }

    // Sanitize string inputs to prevent stored XSS
    const cleanMessage = {
      id: `msg_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`,
      name: name.replace(/<[^>]*>?/gm, '').trim().substring(0, 100),
      email: email.replace(/<[^>]*>?/gm, '').trim().substring(0, 120),
      subject: (subject && typeof subject === 'string')
        ? subject.replace(/<[^>]*>?/gm, '').trim().substring(0, 150)
        : 'Portfolio Inquiry',
      message: message.replace(/<[^>]*>?/gm, '').trim().substring(0, 4000),
      date: new Date().toISOString(),
      read: false
    };

    // Load content.json, prepend message, and write back atomically
    const content = readJsonFile(CONTENT_FILE);
    if (!Array.isArray(content.messages)) {
      content.messages = [];
    }
    content.messages.unshift(cleanMessage);
    writeJsonFile(CONTENT_FILE, content);

    // Trigger optional email notification in background (non-blocking)
    sendEmailNotification(cleanMessage).catch(() => {});

    return res.status(201).json({
      success: true,
      message: 'Thank you! Your message has been sent successfully.'
    });
  } catch (err) {
    console.error('[Contact Submission Error]', err);
    return res.status(500).json({ error: 'Failed to process your message. Please try again.' });
  }
});

/**
 * GET /api/messages (and /api/contact/messages)
 * Admin only: Returns all received contact inquiries.
 */
router.get(['/messages', '/'], requireAuth, (req, res) => {
  try {
    const content = readJsonFile(CONTENT_FILE);
    const messages = Array.isArray(content.messages) ? content.messages : [];
    return res.json(messages);
  } catch (err) {
    console.error('[Fetch Messages Error]', err);
    return res.status(500).json({ error: 'Failed to retrieve messages' });
  }
});

/**
 * PATCH /api/messages/:id (and /api/contact/messages/:id)
 * Admin only: Marks a message as read.
 */
router.patch(['/messages/:id', '/:id'], requireAuth, (req, res) => {
  try {
    const messageId = req.params.id;
    const content = readJsonFile(CONTENT_FILE);

    if (!Array.isArray(content.messages)) {
      return res.status(404).json({ error: 'Message not found' });
    }

    const message = content.messages.find((m) => m.id === messageId);
    if (!message) {
      return res.status(404).json({ error: 'Message not found' });
    }

    message.read = true;
    writeJsonFile(CONTENT_FILE, content);

    return res.json({
      success: true,
      message: 'Message marked as read',
      data: message
    });
  } catch (err) {
    console.error('[Patch Message Error]', err);
    return res.status(500).json({ error: 'Failed to update message status' });
  }
});

/**
 * DELETE /api/messages/:id (and /api/contact/messages/:id)
 * Admin only: Deletes a message by its ID.
 */
router.delete(['/messages/:id', '/:id'], requireAuth, (req, res) => {
  try {
    const messageId = req.params.id;
    const content = readJsonFile(CONTENT_FILE);

    if (!Array.isArray(content.messages)) {
      return res.status(404).json({ error: 'Message not found' });
    }

    const initialLength = content.messages.length;
    content.messages = content.messages.filter((m) => m.id !== messageId);

    if (content.messages.length === initialLength) {
      return res.status(404).json({ error: 'Message not found' });
    }

    writeJsonFile(CONTENT_FILE, content);

    return res.json({
      success: true,
      message: 'Message deleted successfully'
    });
  } catch (err) {
    console.error('[Delete Message Error]', err);
    return res.status(500).json({ error: 'Failed to delete message' });
  }
});

module.exports = router;
