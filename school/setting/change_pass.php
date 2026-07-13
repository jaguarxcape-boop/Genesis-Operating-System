<?php
session_start();
include_once("../connections/connection.php");	
	/// get teachers in the school
	$gt_teach = mysql_query("SELECT concat(title, ' ', lname, ' ', IFNULL(mname, ' '),' ', fname)
							as fulname, staffid, roleid from schoolinfo.staff_tb
							WHERE transfer =0");
?>
<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>St Francis' -</title>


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
                     
                                <table border="0" id="left_first_table">
                                		
                                		<tr>
                                        
                                        		
                                                
                                                
     
                                                <td class="main_content">
                                                	
                                                    
                                                    <table class="ui-corner-all" border="0" id='mid' style="margin-top:3%;">
                                                    
                                                    		<tr class="me">
                                                    		  <td class="ui-corner-top" colspan="3" style="padding:1%;">CHANGE PASSWORD</td> </tr>
                                                            <tr>
                                                              <td colspan="3" style="color:#09C; font-weight:bold;">Please enter your new password twice</td> </tr>
                                                             <tr>
                                                               <td colspan="3">&nbsp;</td> </tr>
         <form action="change_pass_conf.php" method="post">
         
         <tr>
           <td width="29%" class="gred">Enter Password</td> <td colspan="2">
             <input type="password" name="pass1" size="40" required = "required"/>
           </td></tr>
           
            <tr>
           <td width="29%" class="gred">Re-Type Password</td> <td colspan="2">
             <input type="password" name="pass2" size="40" required = "required"/>
           </td></tr>
                                                            <tr id='bgg'><td></td> <td width="11%"></td> <td width="60%"><input type='submit' class="ui-corner-all" id='send' name="send"  value='send'/></td></tr>
                          </form>                                  
                                                    </table>
                                                
                                                
                                                
                                                
                                            
   
                                        
                                  </tr>
                      </table>
                                
                                
                                
                                  
                               
          </div><!--ends main content -->
                    
                    
        
        			
                    
                    <div id="footer_top"></div>
                    
        
        
        </div>
			
</body>
</html>