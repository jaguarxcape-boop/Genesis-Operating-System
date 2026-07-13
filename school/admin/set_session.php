<?php
include_once("../connections/connection.php");	
		

?>

<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>St Francis' - Admission</title>


<link rel="stylesheet" type="text/css" href="../style/main.css" />
<link rel="stylesheet" type="text/css" href="../style/login_style.css" />
<link rel="stylesheet" type="text/css" href="../style/css/ui-lightness/jquery-ui-1.8.16.custom.css" />
<script type="text/javascript" src="../script/js/jquery-1.6.2.min.js" ></script>
<script type="text/javascript" src="../script/js/jquery-1.7.min.js" ></script>

<script type="text/javascript" src="../script/js/jquery-ui-1.8.16.custom.min.js" ></script>




</head>

<body>
		
		<div id="container" class=" ui-widget ui-corner-all">
        
		  
                    
                    
                  
                    <div id="content">  <!--begins  content-->
                     
                                <table width="83%" border="0" id="left_first_table">
                                		
                                		<tr>
                                        
                                        		
   
                                               
                                                <td width="58%" class="main_content">
                                                	
                                                    
                                                    <table width="100%" border="0" class="ui-corner-all" id='mid' style="margin-top:0%;">
                                                    
                                                    		<tr class="me">
                                                    		  <td class="ui-corner-top" colspan="3" style="padding:1%;">SET CURRENT SESSION</td> </tr>
                                                            <tr>
                                                              <td colspan="3" style="color:#09C; font-weight:bold;">&nbsp;</td> 
                                                      </tr>
                                                            
           <form name="frm"  method="post">
         
     <tr>
       <td width="20%" class="gred">Academic Year
         <div style="color:#F00; float:right; font-size:16px" >* </div>
         </td> <td colspan="2">
           <input type="text" name="year" size="20" required="required" />
           
           &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;
           Session
           <input type="text" name="session" size="10" required="required"/>
           
           
           &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;
           Next Session
           <input type="text" name="nt_session" size="10" required="required"/>
             
         </td></tr>
                                                            <tr id='bgg'><td></td> <td width="59%">
                                                            
                                                            <input type='submit' class="ui-corner-all" id='send' name="send1"  value='send'/>
                                                            </td> <td width="21%"></td></tr>
       </form>        
       
       
       <tr> 
       <td colspan="3">
       <?php
	   	if(isset($_POST['send1']))
	   {
		   //get form variables
		   $year = trim($_POST['year']);
		   $session = trim($_POST['session']);
		   $nt_sec = trim($_POST['nt_session']);
		   $term = substr($session,4,1);
		   
		   // if acadic table has been set
		   $check_year = mysql_query("SELECT year, session from schoolinfo.academic_year
									WHERE session ='$session' and year ='$year'");
			if (mysql_num_rows($check_year) ==1)
			{
				echo "Academic year and sessiion has already been set"; exit;
			}
			else
			{
				//inset into academic_year table
				$inset_year = mysql_query("insert into schoolinfo.academic_year
											(year,session,next_session)
											values('$year','$session','$nt_sec')") or die(mysql_error());
				
				// update current_session table
				$update_session = mysql_query("UPDATE schoolassess.current_session 
									set session ='$session',term = '$term', year = '$year'
									WHERE id =1") or die(mysql_error());
				 echo "Session set sucessfully";
			}
	   }
	   ?>
       
       
       </td>
       </tr>
                                                    </table>
                                                
                                           
</td>
                                                
                                                
       
                                        
                                        </tr>
                      </table>
                                
                  
          
<?php
	
	mysql_close($schoolcon);
	?>				
</body>
</html>