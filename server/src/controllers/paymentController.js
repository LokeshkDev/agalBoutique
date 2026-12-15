import Razorpay from "razorpay";
import crypto from "crypto";
import dotenv from "dotenv";
import { pool, isConnected } from "../config/db.js";
import { findInMemoryOrder, updateInMemoryOrder } from "./orderController.js";

dotenv.config();

function getRazorpayClient() {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim();
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();

  if (!keyId || !keySecret) {
    return { client: null, keyId: null, keySecret: null };
  }

  return {
    client: new Razorpay({ key_id: keyId, key_secret: keySecret }),
    keyId,
    keySecret,
  };
}

function isAuthError(err) {
  return (
    err?.statusCode === 401 ||
    err?.error?.code === "BAD_REQUEST_ERROR" && /auth/i.test(err?.error?.description || "") ||
    /authentication/i.test(err?.error?.description || err?.message || "")
  );
}

// POST /api/create-order  |  POST /api/payments/razorpay/order
export async function createRazorpayOrder(req, res) {
  try {
    const { client, keyId } = getRazorpayClient();
    if (!client || !keyId) {
      return res.status(401).json({
        success: false,
        message: "Razorpay authentication credentials are not configured.",
      });
    }

    const { amount, currency = "INR", receipt, orderNumber } = req.body || {};

    let amountInPaise = Number.isFinite(Number(amount)) ? Math.round(Number(amount)) : 0;

    // When tied to an existing boutique order, derive authoritative amount from server record
    if (orderNumber) {
      let serverOrderTotal = null;
      if (pool && isConnected) {
        const [rows] = await pool.query(
          "SELECT total_amount FROM orders WHERE order_number = ? LIMIT 1",
          [orderNumber]
        );
        if (rows.length > 0) {
          serverOrderTotal = parseFloat(rows[0].total_amount);
        }
      } else {
        const memOrder = findInMemoryOrder(orderNumber);
        if (memOrder) {
          serverOrderTotal = parseFloat(memOrder.totalAmount);
        }
      }

      if (serverOrderTotal !== null && Number.isFinite(serverOrderTotal)) {
        amountInPaise = Math.round(serverOrderTotal * 100);
      }
    }

    if (!Number.isInteger(amountInPaise) || amountInPaise < 100) {
      return res.status(400).json({
        success: false,
        message: "Order amount must be at least 100 paise (INR 1.00).",
      });
    }

    const normalizedCurrency = String(currency || "INR").trim().toUpperCase();
    const receiptValue = String(receipt || orderNumber || `receipt_${Date.now()}`).slice(0, 40);

    const razorpayOrder = await client.orders.create({
      amount: amountInPaise,
      currency: normalizedCurrency,
      receipt: receiptValue,
    });

    if (orderNumber) {
      if (pool && isConnected) {
        await pool.query(
          "UPDATE orders SET razorpay_order_id = ? WHERE order_number = ?",
          [razorpayOrder.id, orderNumber]
        );
      } else {
        updateInMemoryOrder(orderNumber, { razorpayOrderId: razorpayOrder.id });
      }
    }

    return res.json({
      success: true,
      order_id: razorpayOrder.id,
      amount: razorpayOrder.amount,
      currency: razorpayOrder.currency,
    });
  } catch (err) {
    console.error("Error creating Razorpay order:", err);
    if (isAuthError(err)) {
      return res.status(401).json({
        success: false,
        message: err?.error?.description || "Razorpay authentication failed.",
      });
    }
    return res.status(500).json({
      success: false,
      message: err?.error?.description || err?.message || "Failed to create Razorpay order",
    });
  }
}

// POST /api/verify-payment  |  POST /api/payments/razorpay/verify
export async function verifyRazorpayPayment(req, res) {
  try {
    const {
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
      orderNumber,
    } = req.body || {};

    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return res.status(400).json({
        success: false,
        message: "Missing required Razorpay verification fields.",
      });
    }

    const { keySecret } = getRazorpayClient();
    if (!keySecret) {
      return res.status(401).json({
        success: false,
        message: "Razorpay secret key is not configured.",
      });
    }

    // Official HMAC-SHA256 Signature Verification
    const body = `${razorpay_order_id}|${razorpay_payment_id}`;
    const expectedSignature = crypto
      .createHmac("sha256", keySecret)
      .update(body)
      .digest("hex");

    const expectedBuf = Buffer.from(expectedSignature, "utf8");
    const providedBuf = Buffer.from(String(razorpay_signature), "utf8");
    const isAuthentic =
      expectedBuf.length === providedBuf.length &&
      crypto.timingSafeEqual(expectedBuf, providedBuf);

    if (!isAuthentic) {
      if (pool && isConnected) {
        if (orderNumber) {
          await pool.query(
            "UPDATE orders SET payment_status = 'failed' WHERE order_number = ?",
            [orderNumber]
          );
        } else {
          await pool.query(
            "UPDATE orders SET payment_status = 'failed' WHERE razorpay_order_id = ?",
            [razorpay_order_id]
          );
        }
      } else {
        updateInMemoryOrder(orderNumber || razorpay_order_id, { paymentStatus: "failed" });
      }

      return res.status(400).json({
        success: false,
        message: "Invalid payment signature. Verification failed.",
      });
    }

    if (pool && isConnected) {
      if (orderNumber) {
        await pool.query(
          "UPDATE orders SET payment_status = 'paid', order_status = 'confirmed', razorpay_payment_id = ?, razorpay_order_id = COALESCE(razorpay_order_id, ?) WHERE order_number = ?",
          [razorpay_payment_id, razorpay_order_id, orderNumber]
        );
      } else {
        await pool.query(
          "UPDATE orders SET payment_status = 'paid', order_status = 'confirmed', razorpay_payment_id = ? WHERE razorpay_order_id = ?",
          [razorpay_payment_id, razorpay_order_id]
        );
      }
    } else {
      updateInMemoryOrder(orderNumber || razorpay_order_id, {
        paymentStatus: "paid",
        orderStatus: "confirmed",
        razorpayPaymentId: razorpay_payment_id,
      });
    }

    return res.json({
      success: true,
      message: "Payment Verified Successfully",
      order_id: razorpay_order_id,
      payment_id: razorpay_payment_id,
      orderNumber: orderNumber || null,
    });
  } catch (err) {
    console.error("Error in verifyRazorpayPayment:", err);
    return res.status(500).json({
      success: false,
      message: "Payment verification error",
    });
  }
}

