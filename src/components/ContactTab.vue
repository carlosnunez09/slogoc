<template>
  <div class="main-content">
    <main class="content-area full-width">
      <div class="contact-card">
        <h2>Contact Me</h2>
        <p style="color: #ccc; margin-bottom: 2rem;">Feel free to reach out for commissions, inquiries, or just to say hi!</p>
        <div class="contact-methods">
          <div class="contact-method">
            <strong>Email:</strong>
            <a href="mailto:your.email@example.com">your.email@example.com</a>
          </div>
          <div class="contact-method">
            <strong>Twitter / X:</strong>
            <a href="#" target="_blank">@YourHandle</a>
          </div>
          <div class="contact-method">
            <strong>Instagram:</strong>
            <a href="#" target="_blank">@YourHandle</a>
          </div>
        </div>
      </div>
    </main>
  </div>
</template>

<style scoped>
.contact-card {
  background: #2a2a2a;
  border: 1px solid #444;
  border-radius: 8px;
  padding: 3rem 2rem;
  max-width: 600px;
  margin: 0 auto;
  text-align: center;
}

.contact-methods {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.contact-method {
  background: #333;
  padding: 1.2rem;
  border-radius: 8px;
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.contact-method a {
  color: #aaaaff;
  text-decoration: none;
  font-weight: bold;
}

.contact-method a:hover {
  text-decoration: underline;
}
</style>
