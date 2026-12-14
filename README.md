# 📈 PricePulse – Product Price Tracking & Analytics Platform

PricePulse is a full-stack web application designed to monitor product prices, analyze historical pricing trends, and provide insights that help users make smarter purchasing decisions.

The application combines a modern React frontend with a Node.js (Express) API and a PostgreSQL database to deliver a seamless and data-driven price tracking experience.

## 🚀 Features

- 📊 **Price Analytics Dashboard** – Visualize product pricing information and key statistics.
- 📉 **Price History Tracking** – Monitor changes in product prices over time.
- 🔍 **Product Price Analysis** – Analyze product pricing data to identify trends.
- 📈 **Interactive Data Visualization** – Present pricing insights through interactive charts.
- ⚡ **RESTful API** – Backend API built with Express and TypeScript, with input validation and tests.
- 🗄️ **Database Integration** – Product, price and history data in PostgreSQL, accessed through Prisma.
- 💻 **Responsive UI** – Modern frontend built with React and TypeScript.
- ☁️ **Cloud Deployment** – Application deployment using Render.

## 🛠️ Tech Stack

| Category | Technologies |
|---|---|
| Frontend | React, TypeScript, Vite, Tailwind CSS |
| Backend | Node.js, Express, TypeScript |
| Database | PostgreSQL, Supabase |
| ORM | Prisma |
| Testing | Vitest, Supertest |
| Data Visualization | Interactive Charts |
| Deployment | Render |
| API | REST API |

## 🏗️ System Architecture

```text
          User
           |
           v
   React + TypeScript
      (Frontend)
           |
           v
   Express + TypeScript
      (Backend API)
           |
           v
       Prisma
           |
           v
  PostgreSQL / Supabase
           |
           v
 Product Data & Analytics
```

## 📂 Project Structure

```text
PricePulse/
│
├── frontend/          # React + TypeScript frontend
│
├── server/            # Express + TypeScript API (see server/README.md)
│
├── README.md          # Project documentation
│
└── ...
```

## ⚙️ Installation & Setup

### 1. Clone the Repository

```bash
git clone https://github.com/Kky2004/PricePulse.git
cd PricePulse
```

### 2. Backend Setup

The API lives in `server/`. Full instructions, including a local database with
sample data, are in [`server/README.md`](server/README.md).

```bash
cd server
npm install
```

Copy `.env.example` to `.env` and fill in the database connection and secrets, then:

```bash
npm run dev
```

The API runs on `http://localhost:8000`.

### 3. Frontend Setup

Navigate to the frontend directory:

```bash
cd frontend
```

Install dependencies:

```bash
npm install
```

Set `VITE_API_BASE_URL=http://localhost:8000` in `frontend/.env.local`, then start the frontend:

```bash
npm run dev
```

It runs on `http://localhost:3000`.

## 🌐 Application Links

- **GitHub Repository:** [PricePulse](https://github.com/Kky2004/PricePulse)
- **Live Demo:** Add your Render deployment URL here.

## 🎯 Project Objective

The primary objective of PricePulse is to develop a data-driven price tracking platform that combines backend API development, database management, and frontend visualization to simplify product price analysis.

This project demonstrates practical experience in full-stack development, REST API design, database integration, and deployment.

## 👩‍💻 Author

**Khushboo Kumari**

B.Tech – MITADT University

[GitHub](https://github.com/Kky2004)

[LinkedIn](https://www.linkedin.com/in/khushboo-kumari-yadav-28333a2a2/)
