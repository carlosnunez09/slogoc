<!--
  TosPage.vue — standalone /tos page.
  Plain static content, no script. Reachable at slogoc.com/tos and linked
  from the commission request form (the "I agree to the Terms of Service"
  checkbox). Lazy-loaded by the router so it doesn't ship in the main bundle.

  /// SUGGESTION: the same Rights/Process/Payment lists and the Will/Won't Draw
  /// box are duplicated inside CommissionsTab.vue (twice — once for desktop
  /// sidebar, once for the mobile accordion). When TOS copy changes you must
  /// update three places. Extract this content into a single JS module
  /// (e.g. src/data/tos.js as { rights: [...], process: [...], payment: [...] })
  /// and render it from <TosPage> and <CommissionsTab>.
-->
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

    <section class="will-wont-box">
      <h2 class="will-wont-title">Will / Won't Draw</h2>
      <div class="will-wont-grid">
        <div class="will-wont-col">
          <h3 class="will-wont-col-title will">WILL DRAW</h3>
          <ul>
            <li>Furry Characters, Digitigrade and Plantigrade</li>
            <li>Animal/Feral Characters</li>
            <li>All Furry/Animal Types (This includes reptiles, amphibians, birds etc)</li>
            <li>Monster/Alien Characters</li>
            <li>Protogens</li>
            <li>OCs and Fanart</li>
            <li>Suggestive content</li>
            <li>Gore</li>
            <li>Chibis/Icons (Same Price as Bust)</li>
            <li>Multiple Characters</li>
          </ul>
        </div>
        <div class="will-wont-col">
          <h3 class="will-wont-col-title wont">WON'T DRAW</h3>
          <ul>
            <li>Mecha Characters (except Protogens)</li>
            <li>Explicit NSFW</li>
            <li>Hyper Realism</li>
          </ul>
        </div>
      </div>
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

.will-wont-box {
  background: var(--bg-panel, #1e1e2e);
  border: 1px solid var(--accent-base, #7b5ea7);
  border-radius: 10px;
  padding: 1.5rem;
  margin-bottom: 2rem;
}

.will-wont-title {
  font-size: 1.1rem;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--accent-light);
  margin-bottom: 1rem;
  border-bottom: 1px solid var(--bg-lighter, #333);
  padding-bottom: 0.4rem;
}

.will-wont-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 1.5rem;
}

.will-wont-col-title {
  font-size: 0.9rem;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  margin: 0 0 0.6rem;
  padding-bottom: 0.3rem;
  border-bottom: 1px solid var(--bg-lighter, #333);
}

.will-wont-col-title.will {
  color: var(--accent-light);
}

.will-wont-col-title.wont {
  color: #e07070;
}

.will-wont-col {
  background: var(--bg-lighter, #2a2a3a);
  border: 1px solid var(--accent-base, #7b5ea7);
  border-radius: 8px;
  padding: 1rem 1.2rem;
}

.will-wont-col ul {
  padding-left: 1.2rem;
  margin: 0;
}

.will-wont-col li {
  margin-bottom: 0.5rem;
  font-size: 0.95rem;
}

@media (max-width: 600px) {
  .will-wont-grid {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 600px) {
  .tos-page {
    padding: 0 1rem 3rem;
    margin: 1.5rem auto;
  }
}
</style>
