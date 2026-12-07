export function Header({ session, onHome, onAuth, onTickets, onOrganizer, onCheckin, onSignOut }) { 
    return <header className="site-header">
                <div className="container header-inner">
                    <button className="brand" onClick={onHome}>Ticketly<span>.</span></button>
                    <nav>
                        <button onClick={onHome}>Discover</button>
                        {session?.user?.role === 'attendee' && <button onClick={onTickets}>My tickets</button>}
                        {session?.user?.role === 'organizer' && <button onClick={onOrganizer}>Organizer</button>}
                        {session?.user?.role === 'staff' && <button onClick={onCheckin}>Check in</button>}
                    </nav>
                    <div className="header-actions">{session ? <><span className="user-email">{session.user.email}</span><button className="host-button" onClick={onSignOut}>Sign out</button></> : <button className="host-button" onClick={onAuth}>Sign in <span>↗</span></button>}</div></div></header> }
