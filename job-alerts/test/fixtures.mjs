// Respuestas de ejemplo con el formato documentado de cada API, para probar sin red.

const nowSec = () => Math.floor(Date.now() / 1000);
const isoAgo = (h) => new Date(Date.now() - h * 3_600_000).toISOString();

export function fixtures({ extraRemotive = [] } = {}) {
  return {
    'remotive.com': {
      '0-legal-notice': 'Remotive API Legal Notice',
      'job-count': 3,
      jobs: [
        {
          id: 1001,
          url: 'https://remotive.com/remote-jobs/software-dev/frontend-react-1001',
          title: 'Frontend Developer (React)',
          company_name: 'Acme',
          category: 'Software Development',
          tags: ['react', 'typescript'],
          job_type: 'full_time',
          publication_date: isoAgo(30).slice(0, 19), // sin zona horaria, como la API
          candidate_required_location: 'Latin America',
          salary: '$2,500 - $3,500/mes',
          description: '<p>Buscamos <b>dev React</b> &amp; Next.js</p>',
        },
        {
          id: 1002,
          url: 'https://remotive.com/remote-jobs/software-dev/backend-1002',
          title: 'Backend Engineer (Go)',
          company_name: 'Beta',
          tags: ['go'],
          publication_date: isoAgo(5).slice(0, 19),
          candidate_required_location: 'Worldwide',
          description: 'Go, Postgres',
        },
        {
          id: 1003,
          url: 'https://remotive.com/remote-jobs/software-dev/react-us-1003',
          title: 'React Engineer',
          company_name: 'Gamma',
          tags: ['react'],
          publication_date: isoAgo(5).slice(0, 19),
          candidate_required_location: 'USA',
          description: 'US only',
        },
        ...extraRemotive,
      ],
    },
    'remoteok.com': [
      { last_updated: nowSec(), legal: 'API Terms of Service: link back to Remote OK' },
      {
        slug: 'remote-ui-developer-delta-2001',
        id: '2001',
        epoch: nowSec() - 3600,
        date: isoAgo(1),
        company: 'Delta',
        position: 'Senior UI Developer',
        tags: ['javascript', 'tailwind'],
        description: '&lt;p&gt;Tailwind lover&lt;/p&gt;',
        location: 'Worldwide',
        salary_min: 60000,
        salary_max: 80000,
        apply_url: 'https://remoteok.com/l/2001',
        url: 'https://remoteok.com/remote-jobs/remote-ui-developer-delta-2001',
      },
      {
        slug: 'old-3000',
        id: '3000',
        epoch: nowSec() - 30 * 86400,
        company: 'Old Co',
        position: 'React Developer',
        tags: ['react'],
        location: '',
        url: 'https://remoteok.com/remote-jobs/old-3000',
      },
    ],
    'weworkremotely.com': `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:media="http://search.yahoo.com/mrss/">
  <channel>
    <title>We Work Remotely: Front-End Programming Jobs</title>
    <item>
      <title>Epsilon Inc: Front-End Engineer (Next.js)</title>
      <region>Anywhere in the World</region>
      <category>Front-End Programming</category>
      <type>Full-Time</type>
      <description>&lt;p&gt;Next.js &amp;amp; React&lt;/p&gt;</description>
      <pubDate>${new Date(Date.now() - 2 * 3_600_000).toUTCString()}</pubDate>
      <guid>https://weworkremotely.com/remote-jobs/epsilon-inc-front-end-engineer</guid>
      <link>https://weworkremotely.com/remote-jobs/epsilon-inc-front-end-engineer?utm_source=rss&amp;utm_medium=feed</link>
    </item>
    <item>
      <title>Bybit: Lifecycle CRM Lead</title>
      <region>Anywhere in the World</region>
      <category>Front-End Programming</category>
      <description>CRM</description>
      <pubDate>${new Date(Date.now() - 2 * 3_600_000).toUTCString()}</pubDate>
      <guid>https://weworkremotely.com/remote-jobs/bybit-crm-lead</guid>
      <link>https://weworkremotely.com/remote-jobs/bybit-crm-lead</link>
    </item>
  </channel>
</rss>`,
    'jobicy.com': {
      apiVersion: '2',
      jobCount: 1,
      jobs: [
        {
          id: 4001,
          url: 'https://jobicy.com/jobs/4001-graphic-designer',
          jobSlug: '4001-graphic-designer',
          jobTitle: 'Graphic Designer &#8211; Brand',
          companyName: 'Zeta &amp; Co',
          jobIndustry: ['Design &amp; Multimedia'],
          jobType: ['Full-Time'],
          jobGeo: 'LATAM',
          jobLevel: 'Junior',
          jobExcerpt: 'Branding, Figma',
          pubDate: new Date(Date.now() - 3_600_000).toISOString().slice(0, 19).replace('T', ' '),
          annualSalaryMin: 20000,
          annualSalaryMax: 30000,
          salaryCurrency: 'USD',
        },
      ],
    },
    'www.getonbrd.com': {
      data: [
        {
          id: 'desarrollador-frontend-eta-remote',
          type: 'job',
          attributes: {
            title: 'Desarrollador Frontend',
            description: '<p>React y Tailwind</p>',
            remote: true,
            remote_modality: 'fully_remote',
            countries: ['Chile', 'Panamá'],
            category_name: 'Programación',
            min_salary: 1800,
            max_salary: 2500,
            published_at: nowSec() - 7200,
            company: { data: { id: 'eta', type: 'company', attributes: { name: 'Eta SpA' } } },
          },
          links: {
            public_url: 'https://www.getonbrd.com/jobs/programming/desarrollador-frontend-eta-remote',
          },
        },
        {
          id: 'frontend-presencial-theta',
          type: 'job',
          attributes: {
            title: 'Frontend Developer React',
            remote: false,
            remote_modality: 'no_remote',
            countries: ['Chile'],
            published_at: nowSec() - 7200,
          },
          links: { public_url: 'https://www.getonbrd.com/jobs/programming/frontend-presencial-theta' },
        },
        {
          id: 'frontend-remoto-local-iota',
          type: 'job',
          attributes: {
            title: 'Frontend Developer React',
            remote: true,
            remote_modality: 'remote_local',
            countries: ['Chile'],
            published_at: nowSec() - 7200,
          },
          links: { public_url: 'https://www.getonbrd.com/jobs/programming/frontend-remoto-local-iota' },
        },
      ],
      meta: { page: 1, per_page: 30, total_pages: 1 },
    },
    'www.freelancer.com': {
      status: 'success',
      result: {
        projects: [
          {
            id: 5001,
            title: 'Landing page in Next.js for a clothing brand',
            seo_url: 'nextjs/Landing-page-Next-clothing-5001',
            preview_description: 'Need a landing page for t-shirt store',
            type: 'fixed',
            budget: { minimum: 250, maximum: 750 },
            currency: { code: 'USD', sign: '$' },
            time_submitted: nowSec() - 1800,
            bid_stats: { bid_count: 7 },
            jobs: [{ name: 'Next.js' }, { name: 'React.js' }],
          },
          {
            id: 5002,
            title: 'Simple logo design for my shop',
            seo_url: 'logo-design/Simple-logo-design-5002',
            preview_description: 'Need a logo',
            type: 'fixed',
            budget: { minimum: 600, maximum: 1500 },
            currency: { code: 'INR', sign: '₹', exchange_rate: 0.012 },
            time_submitted: nowSec() - 1800,
            bid_stats: { bid_count: 40 },
          },
        ],
        total_count: 1,
      },
    },
    'www.reddit.com': `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom" xmlns:media="http://search.yahoo.com/mrss/">
  <title>newest submissions</title>
  <entry>
    <author><name>/u/someone</name><uri>https://www.reddit.com/user/someone</uri></author>
    <category term="DesignJobs" label="r/DesignJobs"/>
    <content type="html">&lt;div class="md"&gt;&lt;p&gt;Need a logo for my apparel brand, paid $150&lt;/p&gt;&lt;/div&gt; submitted by /u/someone</content>
    <id>t3_abc123</id>
    <link href="https://www.reddit.com/r/DesignJobs/comments/abc123/hiring_logo/" />
    <updated>${isoAgo(1)}</updated>
    <published>${isoAgo(1)}</published>
    <title>[Hiring] Logo for apparel brand</title>
  </entry>
  <entry>
    <category term="forhire" label="r/forhire"/>
    <content type="html">I do logos</content>
    <id>t3_def456</id>
    <link href="https://www.reddit.com/r/forhire/comments/def456/for_hire/" />
    <published>${isoAgo(1)}</published>
    <title>[For Hire] Logo designer</title>
  </entry>
</feed>`,
  };
}
