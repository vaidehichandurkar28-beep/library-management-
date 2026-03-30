import React, { useState, useEffect, useMemo } from "react";
import { 
  BrowserRouter as Router, 
  Routes, 
  Route, 
  Link, 
  useNavigate, 
  useLocation 
} from "react-router-dom";
import { 
  signInWithPopup, 
  GoogleAuthProvider, 
  onAuthStateChanged, 
  signOut, 
  User 
} from "firebase/auth";
import { 
  collection, 
  doc, 
  setDoc, 
  getDoc, 
  onSnapshot, 
  query, 
  where, 
  orderBy, 
  addDoc, 
  updateDoc, 
  deleteDoc, 
  serverTimestamp, 
  Timestamp,
  getDocFromServer
} from "firebase/firestore";
import { auth, db } from "./firebase";
import { 
  Library, 
  Book as BookIcon, 
  Users, 
  History, 
  Search, 
  Plus, 
  LogOut, 
  LogIn, 
  Shield, 
  BookOpen, 
  CheckCircle, 
  Clock, 
  AlertCircle, 
  X,
  ChevronRight,
  Filter,
  ArrowLeft
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { format, addDays, isAfter, isBefore } from "date-fns";
import { cn } from "./lib/utils";

// --- Types ---
interface Book {
  id: string;
  title: string;
  author: string;
  isbn: string;
  category: string;
  status: "available" | "borrowed" | "maintenance";
  coverUrl?: string;
  addedAt: Timestamp;
}

interface Member {
  id: string;
  name: string;
  email: string;
  role: "admin" | "member";
  uid: string;
  joinedAt: Timestamp;
}

interface Loan {
  id: string;
  bookId: string;
  memberId: string;
  borrowedAt: Timestamp;
  dueDate: Timestamp;
  returnedAt?: Timestamp;
  status: "active" | "returned" | "overdue";
}

// --- Error Handling ---
enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: any;
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
    },
    operationType,
    path
  }
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  // In a real app, show a toast or error boundary
}

// --- Components ---

const Navbar = ({ user, member, onLogout }: { user: User | null, member: Member | null, onLogout: () => void }) => {
  const location = useLocation();
  const isAdmin = member?.role === "admin";

  return (
    <nav className="sticky top-0 z-50 bg-white/80 backdrop-blur-md border-b border-stone-200 px-6 py-4 flex items-center justify-between">
      <Link to="/" className="flex items-center gap-2 group">
        <div className="w-10 h-10 bg-stone-900 rounded-xl flex items-center justify-center text-white group-hover:bg-stone-800 transition-colors">
          <Library size={24} />
        </div>
        <div>
          <h1 className="font-serif text-xl font-bold tracking-tight text-stone-900">Lumina</h1>
          <p className="text-[10px] uppercase tracking-widest text-stone-500 font-medium">Library System</p>
        </div>
      </Link>

      <div className="flex items-center gap-8">
        <div className="hidden md:flex items-center gap-6">
          <Link to="/books" className={cn("text-sm font-medium transition-colors hover:text-stone-900", location.pathname === "/books" ? "text-stone-900 underline underline-offset-8" : "text-stone-500")}>Books</Link>
          {user && (
            <>
              <Link to="/my-loans" className={cn("text-sm font-medium transition-colors hover:text-stone-900", location.pathname === "/my-loans" ? "text-stone-900 underline underline-offset-8" : "text-stone-500")}>My Loans</Link>
              {isAdmin && (
                <Link to="/admin" className={cn("text-sm font-medium transition-colors hover:text-stone-900", location.pathname === "/admin" ? "text-stone-900 underline underline-offset-8" : "text-stone-500")}>Admin</Link>
              )}
            </>
          )}
        </div>

        {user ? (
          <div className="flex items-center gap-4 pl-8 border-l border-stone-200">
            <div className="flex flex-col items-end">
              <span className="text-sm font-semibold text-stone-900">{user.displayName}</span>
              <span className="text-[10px] uppercase tracking-wider text-stone-500">{member?.role || 'Member'}</span>
            </div>
            <button 
              onClick={onLogout}
              className="p-2 text-stone-400 hover:text-stone-900 transition-colors rounded-full hover:bg-stone-100"
              title="Logout"
            >
              <LogOut size={20} />
            </button>
          </div>
        ) : (
          <button 
            onClick={() => signInWithPopup(auth, new GoogleAuthProvider())}
            className="flex items-center gap-2 bg-stone-900 text-white px-5 py-2.5 rounded-full text-sm font-medium hover:bg-stone-800 transition-all shadow-lg shadow-stone-200"
          >
            <LogIn size={18} />
            Sign In
          </button>
        )}
      </div>
    </nav>
  );
};

const BookCard: React.FC<{ book: Book, onBorrow?: (book: Book) => void }> = ({ book, onBorrow }) => {
  return (
    <motion.div 
      layout
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.95 }}
      className="group bg-white rounded-[32px] p-4 border border-stone-100 shadow-sm hover:shadow-xl hover:shadow-stone-200/50 transition-all duration-500"
    >
      <div className="relative aspect-[3/4] rounded-[24px] overflow-hidden mb-4 bg-stone-50">
        {book.coverUrl ? (
          <img 
            src={book.coverUrl} 
            alt={book.title} 
            className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-110"
            referrerPolicy="no-referrer"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-stone-300">
            <BookIcon size={48} strokeWidth={1} />
          </div>
        )}
        <div className="absolute top-3 right-3">
          <span className={cn(
            "px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider backdrop-blur-md border",
            book.status === "available" ? "bg-emerald-500/10 text-emerald-600 border-emerald-500/20" : 
            book.status === "borrowed" ? "bg-amber-500/10 text-amber-600 border-amber-500/20" : 
            "bg-stone-500/10 text-stone-600 border-stone-500/20"
          )}>
            {book.status}
          </span>
        </div>
      </div>
      
      <div className="px-2">
        <h3 className="font-serif text-lg font-bold text-stone-900 line-clamp-1 leading-tight mb-1">{book.title}</h3>
        <p className="text-sm text-stone-500 mb-4 italic">{book.author}</p>
        
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-bold uppercase tracking-widest text-stone-400">{book.category}</span>
          {book.status === "available" && onBorrow && (
            <button 
              onClick={() => onBorrow(book)}
              className="w-10 h-10 rounded-full bg-stone-900 text-white flex items-center justify-center hover:bg-stone-800 transition-colors shadow-md"
            >
              <ChevronRight size={20} />
            </button>
          )}
        </div>
      </div>
    </motion.div>
  );
};

const Dashboard = ({ books, loans, member }: { books: Book[], loans: Loan[], member: Member | null }) => {
  const stats = useMemo(() => {
    return {
      total: books.length,
      available: books.filter(b => b.status === "available").length,
      borrowed: books.filter(b => b.status === "borrowed").length,
      overdue: loans.filter(l => l.status === "overdue").length,
    };
  }, [books, loans]);

  return (
    <div className="space-y-12">
      <header className="max-w-3xl">
        <h2 className="text-5xl font-serif font-light text-stone-900 mb-4 leading-tight">
          Welcome back, <span className="italic font-normal">{member?.name?.split(' ')[0] || 'Reader'}</span>.
        </h2>
        <p className="text-lg text-stone-500 leading-relaxed">
          Your portal to the world of knowledge. Explore our curated collection of {stats.total} books and manage your reading journey.
        </p>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        {[
          { label: "Total Collection", value: stats.total, icon: BookIcon, color: "text-stone-900" },
          { label: "Available Now", value: stats.available, icon: CheckCircle, color: "text-emerald-600" },
          { label: "Currently Loaned", value: stats.borrowed, icon: BookOpen, color: "text-amber-600" },
          { label: "Overdue Alerts", value: stats.overdue, icon: AlertCircle, color: "text-rose-600" },
        ].map((stat, i) => (
          <div key={i} className="bg-white p-8 rounded-[32px] border border-stone-100 shadow-sm">
            <stat.icon className={cn("mb-4", stat.color)} size={24} />
            <div className="text-4xl font-light text-stone-900 mb-1">{stat.value}</div>
            <div className="text-[10px] uppercase tracking-widest font-bold text-stone-400">{stat.label}</div>
          </div>
        ))}
      </div>

      <section>
        <div className="flex items-center justify-between mb-8">
          <h3 className="font-serif text-2xl font-bold text-stone-900">Recently Added</h3>
          <Link to="/books" className="text-sm font-bold text-stone-900 underline underline-offset-4 hover:text-stone-600 transition-colors">View All</Link>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
          {books.slice(0, 4).map(book => (
            <BookCard key={book.id} book={book} />
          ))}
        </div>
      </section>
    </div>
  );
};

const BooksList = ({ books, onBorrow }: { books: Book[], onBorrow: (book: Book) => void }) => {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");

  const categories = ["All", ...Array.from(new Set(books.map(b => b.category)))];

  const filteredBooks = books.filter(b => {
    const matchesSearch = b.title.toLowerCase().includes(search.toLowerCase()) || 
                         b.author.toLowerCase().includes(search.toLowerCase());
    const matchesCategory = category === "All" || b.category === category;
    return matchesSearch && matchesCategory;
  });

  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <h2 className="font-serif text-4xl font-bold text-stone-900 mb-2">The Collection</h2>
          <p className="text-stone-500">Discover your next favorite story.</p>
        </div>
        
        <div className="flex flex-col sm:flex-row gap-4">
          <div className="relative">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-stone-400" size={18} />
            <input 
              type="text" 
              placeholder="Search title or author..." 
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-12 pr-6 py-3 bg-white border border-stone-200 rounded-full text-sm focus:outline-none focus:ring-2 focus:ring-stone-900/5 transition-all w-full sm:w-64"
            />
          </div>
          <div className="relative">
            <Filter className="absolute left-4 top-1/2 -translate-y-1/2 text-stone-400" size={18} />
            <select 
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="pl-12 pr-10 py-3 bg-white border border-stone-200 rounded-full text-sm focus:outline-none focus:ring-2 focus:ring-stone-900/5 transition-all appearance-none cursor-pointer"
            >
              {categories.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5 gap-8">
        <AnimatePresence mode="popLayout">
          {filteredBooks.map(book => (
            <BookCard key={book.id} book={book} onBorrow={onBorrow} />
          ))}
        </AnimatePresence>
      </div>
      
      {filteredBooks.length === 0 && (
        <div className="py-20 text-center">
          <div className="w-20 h-20 bg-stone-50 rounded-full flex items-center justify-center mx-auto mb-4 text-stone-300">
            <Search size={32} />
          </div>
          <h3 className="text-xl font-serif font-bold text-stone-900 mb-2">No books found</h3>
          <p className="text-stone-500">Try adjusting your search or filters.</p>
        </div>
      )}
    </div>
  );
};

const MyLoans = ({ loans, books, member }: { loans: Loan[], books: Book[], member: Member | null }) => {
  const myLoans = loans.filter(l => l.memberId === member?.id);
  
  const getBook = (id: string) => books.find(b => b.id === id);

  return (
    <div className="space-y-8">
      <div>
        <h2 className="font-serif text-4xl font-bold text-stone-900 mb-2">My Reading History</h2>
        <p className="text-stone-500">Track your current loans and past reads.</p>
      </div>

      <div className="bg-white rounded-[32px] border border-stone-100 shadow-sm overflow-hidden">
        <div className="grid grid-cols-5 p-6 border-b border-stone-100 bg-stone-50/50 text-[10px] font-bold uppercase tracking-widest text-stone-400">
          <div className="col-span-2">Book Details</div>
          <div>Borrowed On</div>
          <div>Due Date</div>
          <div>Status</div>
        </div>
        
        <div className="divide-y divide-stone-100">
          {myLoans.length > 0 ? myLoans.map(loan => {
            const book = getBook(loan.bookId);
            return (
              <div key={loan.id} className="grid grid-cols-5 p-6 items-center hover:bg-stone-50/30 transition-colors">
                <div className="col-span-2 flex items-center gap-4">
                  <div className="w-12 h-16 bg-stone-100 rounded-lg overflow-hidden flex-shrink-0">
                    {book?.coverUrl && <img src={book.coverUrl} className="w-full h-full object-cover" referrerPolicy="no-referrer" />}
                  </div>
                  <div>
                    <h4 className="font-serif font-bold text-stone-900">{book?.title || 'Unknown Book'}</h4>
                    <p className="text-xs text-stone-500 italic">{book?.author}</p>
                  </div>
                </div>
                <div className="text-sm text-stone-600 font-mono">
                  {loan.borrowedAt ? format(loan.borrowedAt.toDate(), "MMM dd, yyyy") : '-'}
                </div>
                <div className="text-sm text-stone-600 font-mono">
                  {loan.dueDate ? format(loan.dueDate.toDate(), "MMM dd, yyyy") : '-'}
                </div>
                <div>
                  <span className={cn(
                    "px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider border",
                    loan.status === "active" ? "bg-emerald-500/10 text-emerald-600 border-emerald-500/20" : 
                    loan.status === "returned" ? "bg-stone-500/10 text-stone-600 border-stone-500/20" : 
                    "bg-rose-500/10 text-rose-600 border-rose-500/20"
                  )}>
                    {loan.status}
                  </span>
                </div>
              </div>
            );
          }) : (
            <div className="p-20 text-center text-stone-400 italic">
              No loan history found.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

const AdminPanel = ({ books, members, loans }: { books: Book[], members: Member[], loans: Loan[] }) => {
  const [view, setView] = useState<"books" | "members" | "loans">("books");
  const [isAddingBook, setIsAddingBook] = useState(false);
  const [newBook, setNewBook] = useState({ title: "", author: "", isbn: "", category: "", coverUrl: "" });

  const handleAddBook = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await addDoc(collection(db, "books"), {
        ...newBook,
        status: "available",
        addedAt: serverTimestamp()
      });
      setNewBook({ title: "", author: "", isbn: "", category: "", coverUrl: "" });
      setIsAddingBook(false);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, "books");
    }
  };

  const handleDeleteBook = async (id: string) => {
    if (confirm("Are you sure you want to delete this book?")) {
      try {
        await deleteDoc(doc(db, "books", id));
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `books/${id}`);
      }
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-serif text-4xl font-bold text-stone-900 mb-2">Management Console</h2>
          <p className="text-stone-500">System administration and inventory control.</p>
        </div>
        <div className="flex bg-stone-100 p-1 rounded-full">
          {(["books", "members", "loans"] as const).map(v => (
            <button 
              key={v}
              onClick={() => setView(v)}
              className={cn(
                "px-6 py-2 rounded-full text-xs font-bold uppercase tracking-widest transition-all",
                view === v ? "bg-white text-stone-900 shadow-sm" : "text-stone-400 hover:text-stone-600"
              )}
            >
              {v}
            </button>
          ))}
        </div>
      </div>

      {view === "books" && (
        <div className="space-y-6">
          <div className="flex justify-end">
            <button 
              onClick={() => setIsAddingBook(true)}
              className="flex items-center gap-2 bg-stone-900 text-white px-6 py-3 rounded-full text-sm font-bold hover:bg-stone-800 transition-all"
            >
              <Plus size={18} />
              Add New Book
            </button>
          </div>

          <div className="bg-white rounded-[32px] border border-stone-100 shadow-sm overflow-hidden">
            <div className="grid grid-cols-6 p-6 border-b border-stone-100 bg-stone-50/50 text-[10px] font-bold uppercase tracking-widest text-stone-400">
              <div className="col-span-2">Book</div>
              <div>ISBN</div>
              <div>Category</div>
              <div>Status</div>
              <div className="text-right">Actions</div>
            </div>
            <div className="divide-y divide-stone-100">
              {books.map(book => (
                <div key={book.id} className="grid grid-cols-6 p-6 items-center hover:bg-stone-50/30 transition-colors">
                  <div className="col-span-2 flex items-center gap-4">
                    <div className="w-10 h-14 bg-stone-100 rounded-lg overflow-hidden flex-shrink-0">
                      {book.coverUrl && <img src={book.coverUrl} className="w-full h-full object-cover" referrerPolicy="no-referrer" />}
                    </div>
                    <div>
                      <h4 className="font-serif font-bold text-stone-900">{book.title}</h4>
                      <p className="text-xs text-stone-500 italic">{book.author}</p>
                    </div>
                  </div>
                  <div className="text-xs font-mono text-stone-500">{book.isbn}</div>
                  <div className="text-xs text-stone-600">{book.category}</div>
                  <div>
                    <span className={cn(
                      "px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider border",
                      book.status === "available" ? "bg-emerald-500/10 text-emerald-600 border-emerald-500/20" : "bg-amber-500/10 text-amber-600 border-amber-500/20"
                    )}>
                      {book.status}
                    </span>
                  </div>
                  <div className="text-right">
                    <button 
                      onClick={() => handleDeleteBook(book.id)}
                      className="text-stone-400 hover:text-rose-600 transition-colors p-2"
                    >
                      <X size={18} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {view === "members" && (
        <div className="bg-white rounded-[32px] border border-stone-100 shadow-sm overflow-hidden">
          <div className="grid grid-cols-4 p-6 border-b border-stone-100 bg-stone-50/50 text-[10px] font-bold uppercase tracking-widest text-stone-400">
            <div>Name</div>
            <div>Email</div>
            <div>Role</div>
            <div>Joined</div>
          </div>
          <div className="divide-y divide-stone-100">
            {members.map(m => (
              <div key={m.id} className="grid grid-cols-4 p-6 items-center hover:bg-stone-50/30 transition-colors">
                <div className="font-bold text-stone-900">{m.name}</div>
                <div className="text-sm text-stone-500">{m.email}</div>
                <div>
                  <span className={cn(
                    "px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider border",
                    m.role === "admin" ? "bg-stone-900 text-white" : "bg-stone-100 text-stone-600 border-stone-200"
                  )}>
                    {m.role}
                  </span>
                </div>
                <div className="text-xs text-stone-400 font-mono">
                  {m.joinedAt ? format(m.joinedAt.toDate(), "MMM dd, yyyy") : '-'}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {view === "loans" && (
        <div className="bg-white rounded-[32px] border border-stone-100 shadow-sm overflow-hidden">
          <div className="grid grid-cols-5 p-6 border-b border-stone-100 bg-stone-50/50 text-[10px] font-bold uppercase tracking-widest text-stone-400">
            <div>Book ID</div>
            <div>Member ID</div>
            <div>Borrowed</div>
            <div>Due</div>
            <div>Status</div>
          </div>
          <div className="divide-y divide-stone-100">
            {loans.map(l => (
              <div key={l.id} className="grid grid-cols-5 p-6 items-center hover:bg-stone-50/30 transition-colors">
                <div className="text-xs font-mono text-stone-500">{l.bookId}</div>
                <div className="text-xs font-mono text-stone-500">{l.memberId}</div>
                <div className="text-xs text-stone-600">
                  {l.borrowedAt ? format(l.borrowedAt.toDate(), "MMM dd, yyyy") : '-'}
                </div>
                <div className="text-xs text-stone-600">
                  {l.dueDate ? format(l.dueDate.toDate(), "MMM dd, yyyy") : '-'}
                </div>
                <div>
                  <span className={cn(
                    "px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider border",
                    l.status === "active" ? "bg-emerald-500/10 text-emerald-600 border-emerald-500/20" : 
                    l.status === "returned" ? "bg-stone-500/10 text-stone-600 border-stone-500/20" : 
                    "bg-rose-500/10 text-rose-600 border-rose-500/20"
                  )}>
                    {l.status}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Add Book Modal */}
      <AnimatePresence>
        {isAddingBook && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-6">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsAddingBook(false)}
              className="absolute inset-0 bg-stone-900/40 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="relative bg-white w-full max-w-xl rounded-[40px] p-10 shadow-2xl overflow-hidden"
            >
              <button onClick={() => setIsAddingBook(false)} className="absolute top-8 right-8 text-stone-400 hover:text-stone-900 transition-colors">
                <X size={24} />
              </button>
              
              <h3 className="font-serif text-3xl font-bold text-stone-900 mb-8">Add New Book</h3>
              
              <form onSubmit={handleAddBook} className="space-y-6">
                <div className="grid grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <label className="text-[10px] font-bold uppercase tracking-widest text-stone-400">Title</label>
                    <input 
                      required
                      type="text" 
                      value={newBook.title}
                      onChange={e => setNewBook({...newBook, title: e.target.value})}
                      className="w-full px-5 py-3 bg-stone-50 border border-stone-100 rounded-2xl text-sm focus:outline-none focus:ring-2 focus:ring-stone-900/5 transition-all"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-[10px] font-bold uppercase tracking-widest text-stone-400">Author</label>
                    <input 
                      required
                      type="text" 
                      value={newBook.author}
                      onChange={e => setNewBook({...newBook, author: e.target.value})}
                      className="w-full px-5 py-3 bg-stone-50 border border-stone-100 rounded-2xl text-sm focus:outline-none focus:ring-2 focus:ring-stone-900/5 transition-all"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <label className="text-[10px] font-bold uppercase tracking-widest text-stone-400">ISBN</label>
                    <input 
                      required
                      type="text" 
                      value={newBook.isbn}
                      onChange={e => setNewBook({...newBook, isbn: e.target.value})}
                      className="w-full px-5 py-3 bg-stone-50 border border-stone-100 rounded-2xl text-sm focus:outline-none focus:ring-2 focus:ring-stone-900/5 transition-all"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-[10px] font-bold uppercase tracking-widest text-stone-400">Category</label>
                    <input 
                      required
                      type="text" 
                      value={newBook.category}
                      onChange={e => setNewBook({...newBook, category: e.target.value})}
                      className="w-full px-5 py-3 bg-stone-50 border border-stone-100 rounded-2xl text-sm focus:outline-none focus:ring-2 focus:ring-stone-900/5 transition-all"
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-bold uppercase tracking-widest text-stone-400">Cover URL (Optional)</label>
                  <input 
                    type="url" 
                    value={newBook.coverUrl}
                    onChange={e => setNewBook({...newBook, coverUrl: e.target.value})}
                    className="w-full px-5 py-3 bg-stone-50 border border-stone-100 rounded-2xl text-sm focus:outline-none focus:ring-2 focus:ring-stone-900/5 transition-all"
                  />
                </div>
                
                <button 
                  type="submit"
                  className="w-full py-4 bg-stone-900 text-white rounded-2xl font-bold hover:bg-stone-800 transition-all shadow-xl shadow-stone-200 mt-4"
                >
                  Add to Inventory
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

// --- Main App ---

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [member, setMember] = useState<Member | null>(null);
  const [books, setBooks] = useState<Book[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [loans, setLoans] = useState<Loan[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedBook, setSelectedBook] = useState<Book | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      if (u) {
        // Check if member exists, if not create
        const memberRef = doc(db, "members", u.uid);
        const memberSnap = await getDoc(memberRef);
        
        if (memberSnap.exists()) {
          setMember({ id: memberSnap.id, ...memberSnap.data() } as Member);
        } else {
          const isDefaultAdmin = u.email === "vaidehichandurkar28@gmail.com";
          const newMember = {
            name: u.displayName || "Anonymous",
            email: u.email || "",
            role: isDefaultAdmin ? "admin" : "member",
            uid: u.uid,
            joinedAt: serverTimestamp()
          };
          await setDoc(memberRef, newMember);
          // Fetch again to get the timestamp correctly
          const updatedSnap = await getDoc(memberRef);
          setMember({ id: updatedSnap.id, ...updatedSnap.data() } as Member);
        }
      } else {
        setMember(null);
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!user) return;

    const unsubBooks = onSnapshot(collection(db, "books"), (snap) => {
      setBooks(snap.docs.map(d => ({ id: d.id, ...d.data() } as Book)));
    }, (err) => handleFirestoreError(err, OperationType.LIST, "books"));

    const unsubLoans = onSnapshot(collection(db, "loans"), (snap) => {
      setLoans(snap.docs.map(d => ({ id: d.id, ...d.data() } as Loan)));
    }, (err) => handleFirestoreError(err, OperationType.LIST, "loans"));

    if (member?.role === "admin") {
      const unsubMembers = onSnapshot(collection(db, "members"), (snap) => {
        setMembers(snap.docs.map(d => ({ id: d.id, ...d.data() } as Member)));
      }, (err) => handleFirestoreError(err, OperationType.LIST, "members"));
      return () => { unsubBooks(); unsubLoans(); unsubMembers(); };
    }

    return () => { unsubBooks(); unsubLoans(); };
  }, [user, member]);

  const handleBorrow = async (book: Book) => {
    if (!member) return;
    
    try {
      // 1. Create Loan
      const loanData = {
        bookId: book.id,
        memberId: member.id,
        borrowedAt: serverTimestamp(),
        dueDate: Timestamp.fromDate(addDays(new Date(), 14)), // 2 weeks
        status: "active"
      };
      await addDoc(collection(db, "loans"), loanData);
      
      // 2. Update Book Status
      await updateDoc(doc(db, "books", book.id), {
        status: "borrowed"
      });
      
      setSelectedBook(null);
      alert(`Successfully borrowed "${book.title}"! Due in 14 days.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, "loans");
    }
  };

  if (loading) {
    return (
      <div className="h-screen flex items-center justify-center bg-stone-50">
        <motion.div 
          animate={{ rotate: 360 }}
          transition={{ duration: 2, repeat: Infinity, ease: "linear" }}
          className="text-stone-300"
        >
          <Library size={48} strokeWidth={1} />
        </motion.div>
      </div>
    );
  }

  return (
    <Router>
      <div className="min-h-screen bg-stone-50 font-sans text-stone-900">
        <Navbar user={user} member={member} onLogout={() => signOut(auth)} />
        
        <main className="max-w-7xl mx-auto px-6 py-12">
          <Routes>
            <Route path="/" element={<Dashboard books={books} loans={loans} member={member} />} />
            <Route path="/books" element={<BooksList books={books} onBorrow={setSelectedBook} />} />
            <Route path="/my-loans" element={<MyLoans loans={loans} books={books} member={member} />} />
            <Route path="/admin" element={member?.role === "admin" ? <AdminPanel books={books} members={members} loans={loans} /> : <div className="text-center py-20">Access Denied</div>} />
          </Routes>
        </main>

        {/* Borrow Confirmation Modal */}
        <AnimatePresence>
          {selectedBook && (
            <div className="fixed inset-0 z-[100] flex items-center justify-center p-6">
              <motion.div 
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setSelectedBook(null)}
                className="absolute inset-0 bg-stone-900/40 backdrop-blur-sm"
              />
              <motion.div 
                initial={{ opacity: 0, scale: 0.95, y: 20 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 20 }}
                className="relative bg-white w-full max-w-md rounded-[40px] p-10 shadow-2xl text-center"
              >
                <div className="w-20 h-20 bg-emerald-50 rounded-full flex items-center justify-center mx-auto mb-6 text-emerald-600">
                  <BookOpen size={32} />
                </div>
                <h3 className="font-serif text-2xl font-bold text-stone-900 mb-2">Borrow this book?</h3>
                <p className="text-stone-500 mb-8 italic">"{selectedBook.title}" by {selectedBook.author}</p>
                
                <div className="flex flex-col gap-3">
                  <button 
                    onClick={() => handleBorrow(selectedBook)}
                    className="w-full py-4 bg-stone-900 text-white rounded-2xl font-bold hover:bg-stone-800 transition-all shadow-xl shadow-stone-200"
                  >
                    Confirm Borrow
                  </button>
                  <button 
                    onClick={() => setSelectedBook(null)}
                    className="w-full py-4 bg-white text-stone-500 rounded-2xl font-bold hover:bg-stone-50 transition-all"
                  >
                    Cancel
                  </button>
                </div>
                
                <p className="mt-6 text-[10px] uppercase tracking-widest text-stone-400 font-bold">
                  Due date: {format(addDays(new Date(), 14), "MMMM dd, yyyy")}
                </p>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        <footer className="max-w-7xl mx-auto px-6 py-12 border-t border-stone-200 flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-2 opacity-50">
            <Library size={20} />
            <span className="font-serif font-bold">Lumina</span>
          </div>
          <p className="text-xs text-stone-400 uppercase tracking-widest font-bold">
            © 2026 Lumina Library System • Built with AI Studio
          </p>
        </footer>
      </div>
    </Router>
  );
}
