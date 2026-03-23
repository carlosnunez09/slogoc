<template>
  <div class="tos-page">
    <h1>Terms of Service</h1>
    <p class="tos-intro">By submitting a commission request, you agree to the following terms.</p>

    <section class="tos-group">
      <h2>Rights</h2>
      <ul>
        <li>Commissions are fully yours after purchase for personal and commercial use (including reposting), though you must credit me where applicable.</li>
        <li>I still have permission to use your commission in posts/portfolios, unless you specifically request for me not to.</li>
        <li><strong>Putting my work into any AI engine is prohibited.</strong></li>
        <li>I maintain my right to decline a commission if I feel the request falls under subjects I do not feel good drawing.</li>
      </ul>
    </section>

    <section class="tos-group">
      <h2>Process</h2>
      <ul>
        <li>Your commission should be finished within 2 weeks (assuming no issues occur). After 1 month you may ask for a full refund despite the progress of the commission.</li>
        <li>Please provide visual references if possible. Non-visual references may result in additional fees. Providing visual references helps me guarantee that I can better fulfill your request and avoid unnecessary mistakes in the process.</li>
        <li>I will send progress images of the sketch (and flat color if necessary) for your review to approve or make revisions before I proceed to finish the artwork. You can also ask for updates between these points at any time. All progress images will be watermarked.</li>
        <li>Once the finalized artwork is accepted, I will email you full res .png files of the work and watermarked .pngs for social media posting. No physical product will be delivered.</li>
      </ul>
    </section>

    <section class="tos-group">
      <h2>Payment</h2>
      <ul>
        <li>Listed prices are the base price, all are in USD.</li>
        <li>Payment is via PayPal only. An invoice will be sent by me. A deposit of at least 50% the total cost must be paid before I start working. Once the sketch is approved, the remaining balance must be paid in full before I continue working and finish up your request.</li>
        <li>If for any reason you need to cancel your commission after paying a deposit, I will only refund 75% of what you've already paid; the remaining 25% is an inconvenience fee.</li>
        <li>If I need to cancel the commission for any reason, you will get a full refund and the full resolution of any artwork I have completed to that point.</li>
        <li>Once I am finished, I will send one final check for your review. Three (3) minor revisions may be requested. More than three (3) will incur an additional fee that needs paid before I continue.</li>
      </ul>
    </section>
  </div>
</template>

<style scoped>
.tos-page {
  max-width: 800px;
  margin: 3rem auto;
  padding: 0 2rem 4rem;
  color: #ddd;
  font-family: inherit;
  line-height: 1.7;
}

h1 {
  font-size: 2rem;
  margin-bottom: 0.5rem;
  border-bottom: 2px solid var(--bg-lighter);
  padding-bottom: 0.75rem;
}

.tos-intro {
  color: #aaa;
  margin-bottom: 2rem;
}

.tos-group {
  margin-bottom: 2rem;
}

.tos-group h2 {
  font-size: 1.1rem;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--accent-light);
  margin-bottom: 0.75rem;
  border-bottom: 1px solid var(--bg-lighter);
  padding-bottom: 0.4rem;
}

.tos-group ul {
  padding-left: 1.4rem;
  margin: 0;
}

.tos-group li {
  margin-bottom: 0.6rem;
}

strong {
  color: #fff;
}

@media (max-width: 600px) {
  .tos-page {
    padding: 0 1rem 3rem;
    margin: 1.5rem auto;
  }
}
</style>
