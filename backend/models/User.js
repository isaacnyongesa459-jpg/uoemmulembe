const { query } = require('../config/db');
exports.create = (email, passwordHash, name, role = 'user') => query('INSERT INTO users (email,password_hash,full_name,role) VALUES ($1,$2,$3,$4) RETURNING id,email,full_name,role,created_at', [email, passwordHash, name, role]);
exports.findByEmail = (email) => query('SELECT * FROM users WHERE lower(email)=lower($1)', [email]);
exports.findById = (id) => query('SELECT id,email,full_name,role,created_at FROM users WHERE id=$1', [id]);
