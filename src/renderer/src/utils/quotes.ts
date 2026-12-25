import type { CustomQuote } from '@shared/types'

export interface QuoteItem {
  text: string
  author: string
  isCustom?: boolean
}

export const CURATED_QUOTES: QuoteItem[] = [
  // Stoic & Calm
  {
    text: 'You have power over your mind, not outside events. Realize this, and you will find strength.',
    author: 'Marcus Aurelius'
  },
  {
    text: 'Waste no more time arguing about what a good person should be. Be one.',
    author: 'Marcus Aurelius'
  },
  {
    text: 'The impediment to action advances action. What stands in the way becomes the way.',
    author: 'Marcus Aurelius'
  },
  {
    text: 'If it is not right, do not do it. If it is not true, do not say it.',
    author: 'Marcus Aurelius'
  },
  {
    text: 'Concentrate every minute on doing what is in front of you with precise and genuine seriousness.',
    author: 'Marcus Aurelius'
  },
  {
    text: 'Very little is needed to make a happy life; it is all within yourself, in your way of thinking.',
    author: 'Marcus Aurelius'
  },
  {
    text: 'We suffer more often in imagination than in reality.',
    author: 'Seneca'
  },
  {
    text: 'It is not that we have a short time to live, but that we waste a lot of it.',
    author: 'Seneca'
  },
  {
    text: 'Luck is what happens when preparation meets opportunity.',
    author: 'Seneca'
  },
  {
    text: 'Begin at once to live, and count each separate day as a separate life.',
    author: 'Seneca'
  },
  {
    text: 'He who is brave is free.',
    author: 'Seneca'
  },
  {
    text: 'Difficulties strengthen the mind, as labor does the body.',
    author: 'Seneca'
  },
  {
    text: 'First say to yourself what you would be; and then do what you have to do.',
    author: 'Epictetus'
  },
  {
    text: 'No great thing is created suddenly.',
    author: 'Epictetus'
  },
  {
    text: 'Wealth consists not in having great possessions, but in having few wants.',
    author: 'Epictetus'
  },
  {
    text: 'Make the best use of what is in your power, and take the rest as it happens.',
    author: 'Epictetus'
  },
  {
    text: 'Nature does not hurry, yet everything is accomplished.',
    author: 'Lao Tzu'
  },
  {
    text: 'A journey of a thousand miles begins with a single step.',
    author: 'Lao Tzu'
  },
  {
    text: 'To attain knowledge, add things every day. To attain wisdom, remove things every day.',
    author: 'Lao Tzu'
  },
  {
    text: 'Silence is a source of great strength.',
    author: 'Lao Tzu'
  },
  {
    text: 'Knowing others is intelligence; knowing yourself is true wisdom.',
    author: 'Lao Tzu'
  },
  {
    text: 'Be content with what you have; rejoice in the way things are.',
    author: 'Lao Tzu'
  },
  {
    text: 'Calm mind brings inner strength and self-confidence.',
    author: 'Dalai Lama'
  },
  {
    text: 'The quieter you become, the more you are able to hear.',
    author: 'Rumi'
  },
  {
    text: 'Do not dwell in the past, do not dream of the future, concentrate the mind on the present moment.',
    author: 'Buddha'
  },
  {
    text: 'Between stimulus and response there is a space. In that space is our power to choose.',
    author: 'Viktor Frankl'
  },
  {
    text: 'How we spend our days is, of course, how we spend our lives.',
    author: 'Annie Dillard'
  },
  {
    text: 'Attention is the rarest and purest form of generosity.',
    author: 'Simone Weil'
  },
  {
    text: 'Nothing is worth more than this day.',
    author: 'Johann Wolfgang von Goethe'
  },
  {
    text: 'Act as if what you do makes a difference. It does.',
    author: 'William James'
  },

  // Focus & Craft
  {
    text: 'Less, but better.',
    author: 'Dieter Rams'
  },
  {
    text: 'Good design is as little design as possible.',
    author: 'Dieter Rams'
  },
  {
    text: 'Simplicity is the ultimate sophistication.',
    author: 'Leonardo da Vinci'
  },
  {
    text: 'Details are not the details. They make the design.',
    author: 'Charles Eames'
  },
  {
    text: 'We are what we repeatedly do. Excellence, then, is not an act, but a habit.',
    author: 'Will Durant'
  },
  {
    text: 'What we choose to focus on and what we choose to ignore defines the quality of our life.',
    author: 'Cal Newport'
  },
  {
    text: 'Clarity about what matters provides clarity about what does not.',
    author: 'Cal Newport'
  },
  {
    text: 'Do fewer things. Work at a natural pace. Obsess over quality.',
    author: 'Cal Newport'
  },
  {
    text: 'You do not rise to the level of your goals. You fall to the level of your systems.',
    author: 'James Clear'
  },
  {
    text: 'Every action you take is a vote for the type of person you wish to become.',
    author: 'James Clear'
  },
  {
    text: 'Small habits make a big difference when compounded over time.',
    author: 'James Clear'
  },
  {
    text: 'The secret of getting ahead is getting started.',
    author: 'Mark Twain'
  },
  {
    text: 'Action cures fear.',
    author: 'David J. Schwartz'
  },
  {
    text: 'Done is better than perfect.',
    author: 'Sheryl Sandberg'
  },
  {
    text: 'Focus is a matter of deciding what things you are not going to do.',
    author: 'John Carmack'
  },
  {
    text: 'It is not daily increase, but daily decrease. Hack away at the unessential.',
    author: 'Bruce Lee'
  },
  {
    text: 'Long-term consistency trumps short-term intensity.',
    author: 'Bruce Lee'
  },
  {
    text: 'Knowing is not enough, we must apply. Willing is not enough, we must do.',
    author: 'Bruce Lee'
  },
  {
    text: 'The most important thing is to keep the most important thing the most important thing.',
    author: 'Stephen Covey'
  },
  {
    text: 'There is nothing so useless as doing efficiently that which should not be done at all.',
    author: 'Peter Drucker'
  },
  {
    text: 'Until we can manage time, we can manage nothing else.',
    author: 'Peter Drucker'
  },
  {
    text: 'Plans are nothing; planning is everything.',
    author: 'Dwight D. Eisenhower'
  },
  {
    text: 'Amateurs sit and wait for inspiration; the rest of us just get up and go to work.',
    author: 'Stephen King'
  },
  {
    text: 'If you spend too much time thinking about a thing, you will never get it done.',
    author: 'Bruce Lee'
  },
  {
    text: 'Do not confuse motion and progress.',
    author: 'Alfred A. Montapert'
  },
  {
    text: 'Work expands so as to fill the time available for its completion.',
    author: 'C. Northcote Parkinson'
  },
  {
    text: 'Make things as simple as possible, but not simpler.',
    author: 'Albert Einstein'
  },
  {
    text: 'An ounce of action is worth a ton of theory.',
    author: 'Ralph Waldo Emerson'
  },
  {
    text: 'Well begun is half done.',
    author: 'Aristotle'
  },
  {
    text: 'Discipline is choosing between what you want now and what you want most.',
    author: 'Abraham Lincoln'
  },

  // Creativity, Clarity & Simplicity
  {
    text: 'The best work is the work you would do even if nobody was watching.',
    author: 'Rick Rubin'
  },
  {
    text: 'Look for what you notice that no one else notices.',
    author: 'Rick Rubin'
  },
  {
    text: 'Live in the questions, and let your work answer them slowly.',
    author: 'Rainer Maria Rilke'
  },
  {
    text: 'Creativity is just connecting things.',
    author: 'Steve Jobs'
  },
  {
    text: 'Simple can be harder than complex. You have to work hard to get your thinking clean.',
    author: 'Steve Jobs'
  },
  {
    text: 'Make something people want, starting with something you yourself genuinely need.',
    author: 'Paul Graham'
  },
  {
    text: 'Keep your identity small and your curiosity wide.',
    author: 'Paul Graham'
  },
  {
    text: 'Inspiration exists, but it has to find you working.',
    author: 'Pablo Picasso'
  },
  {
    text: 'Learn the rules like a pro, so you can break them like an artist.',
    author: 'Pablo Picasso'
  },
  {
    text: 'Start where you are. Use what you have. Do what you can.',
    author: 'Arthur Ashe'
  },
  {
    text: 'Simplicity is about subtracting the obvious and adding the meaningful.',
    author: 'John Maeda'
  },
  {
    text: 'Perfection is achieved not when there is nothing more to add, but when there is nothing left to take away.',
    author: 'Antoine de Saint-Exupery'
  },
  {
    text: 'The real measure of any time management technique is whether it helps you neglect the right things.',
    author: 'Oliver Burkeman'
  },
  {
    text: 'Pay yourself first with your best hour of the morning.',
    author: 'Oliver Burkeman'
  },
  {
    text: 'Stop trying to clear the decks before you begin the work that matters.',
    author: 'Oliver Burkeman'
  },
  {
    text: 'A calm mind, a fit body, and a house full of love cannot be bought. They must be earned.',
    author: 'Naval Ravikant'
  },
  {
    text: 'Impatience with actions, patience with results.',
    author: 'Naval Ravikant'
  },
  {
    text: 'Clear thinking becomes clear writing; one cannot exist without the other.',
    author: 'William Zinsser'
  },
  {
    text: 'Clutter is the disease of modern writing and modern work. Simplify relentlessly.',
    author: 'William Zinsser'
  },
  {
    text: 'Guard your mornings; they set the tone for everything that follows.',
    author: 'Robin Sharma'
  },
  {
    text: 'Energy flows where attention goes.',
    author: 'Tony Robbins'
  },
  {
    text: 'A good plan violently executed now is better than a perfect plan next week.',
    author: 'George S. Patton'
  },
  {
    text: 'Small deeds done are better than great deeds planned.',
    author: 'Peter Marshall'
  },
  {
    text: 'Slow is smooth, and smooth is fast.',
    author: 'Navy SEAL Maxim'
  },
  {
    text: 'Do one thing at a time, and while doing it, put your whole soul into it.',
    author: 'Swami Vivekananda'
  },
  {
    text: 'Arise, awake, and stop not until the goal is reached.',
    author: 'Swami Vivekananda'
  },
  {
    text: 'It always seems impossible until it is done.',
    author: 'Nelson Mandela'
  },
  {
    text: 'Whether you think you can, or you think you cannot, you are right.',
    author: 'Henry Ford'
  },
  {
    text: 'Quality means doing it right when no one is looking.',
    author: 'Henry Ford'
  },
  {
    text: 'The way to get started is to quit talking and begin doing.',
    author: 'Walt Disney'
  },
  {
    text: 'Keep going. Everything you need will come to you at the right time.',
    author: 'Unknown'
  },
  {
    text: 'Protect your focus like your life depends on it, because your days do.',
    author: 'Greg McKeown'
  },
  {
    text: 'If it is not a clear yes, then it is a clear no.',
    author: 'Greg McKeown'
  },
  {
    text: 'You can do anything, but not everything.',
    author: 'David Allen'
  },
  {
    text: 'Your mind is for having ideas, not holding them.',
    author: 'David Allen'
  },
  {
    text: 'The best time to plant a tree was twenty years ago. The second best time is today.',
    author: 'Chinese Proverb'
  },
  {
    text: 'Fall seven times, stand up eight.',
    author: 'Japanese Proverb'
  },
  {
    text: 'Vision without execution is hallucination.',
    author: 'Thomas Edison'
  },
  {
    text: 'Genius is one percent inspiration and ninety-nine percent perspiration.',
    author: 'Thomas Edison'
  },
  {
    text: 'Stay hungry, stay foolish.',
    author: 'Stewart Brand'
  },
  {
    text: 'What gets measured gets managed.',
    author: 'Peter Drucker'
  },
  {
    text: 'Do today what others will not, so tomorrow you can do what others cannot.',
    author: 'Jerry Rice'
  },
  {
    text: 'Do not watch the clock; do what it does. Keep going.',
    author: 'Sam Levenson'
  },
  {
    text: 'A smooth sea never made a skilled sailor.',
    author: 'Franklin D. Roosevelt'
  },
  {
    text: 'What you do every day matters more than what you do once in a while.',
    author: 'Gretchen Rubin'
  },
  {
    text: 'Outer order contributes to inner calm.',
    author: 'Gretchen Rubin'
  },
  {
    text: 'Finish each day and be done with it. Tomorrow is a new day.',
    author: 'Ralph Waldo Emerson'
  },
  {
    text: 'The only way out is through.',
    author: 'Robert Frost'
  },
  {
    text: 'Great things are done by a series of small things brought together.',
    author: 'Vincent van Gogh'
  },
  {
    text: 'Be stubborn on vision, but flexible on details.',
    author: 'Jeff Bezos'
  },
  {
    text: 'Take care of the minutes and the hours will take care of themselves.',
    author: 'Lord Chesterfield'
  },
  {
    text: 'Rest is not idleness; it is part of the rhythm of doing good work.',
    author: 'John Lubbock'
  },
  {
    text: 'Move with quiet intention, not frantic speed.',
    author: 'Unknown'
  },
  {
    text: 'Build the day you want to look back on tonight.',
    author: 'Unknown'
  },
  {
    text: 'One focused hour beats four distracted ones.',
    author: 'Unknown'
  },
  {
    text: 'Clear space, clear head, clear work.',
    author: 'Unknown'
  }
]

function hashDateKey(dateKey: string): number {
  let hash = 2166136261
  for (let i = 0; i < dateKey.length; i += 1) {
    hash ^= dateKey.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}

export function getDailyQuote(
  dateKey: string,
  customQuotes: CustomQuote[],
  shuffleOffset = 0
): QuoteItem {
  const customItems: QuoteItem[] = customQuotes
    .filter((q) => q.text.trim().length > 0)
    .map((q) => ({
      text: q.text.trim(),
      author: q.author.trim() || 'Personal',
      isCustom: true
    }))

  const pool: QuoteItem[] = [...customItems, ...CURATED_QUOTES]
  const baseIndex = hashDateKey(dateKey) % pool.length
  const idx = (baseIndex + shuffleOffset) % pool.length
  return pool[idx]
}
