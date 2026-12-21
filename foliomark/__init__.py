from pathlib import Path

__version__ = '1.3.0'

SAMPLES = Path(__file__).parent / 'samples'
LEVELS = ('Public', 'Internal', 'Confidential', 'Restricted')
DEMO = (
    ('Partner agreement', 'Legal', 'Confidential', 'partner-agreement.txt', False),
    ('Q3 operating plan', 'Operations', 'Internal', 'operating-plan.txt', True),
    ('Product roadmap', 'Product', 'Restricted', 'product-roadmap.txt', False),
    ('Brand usage guide', 'Marketing', 'Public', 'brand-guide.txt', True),
    ('Vendor onboarding', 'Procurement', 'Internal', 'vendor-onboarding.txt', True),
)
