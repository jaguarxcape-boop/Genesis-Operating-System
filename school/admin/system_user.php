<?php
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
                                                    		  <td class="ui-corner-top" colspan="3" style="padding:1%;">SYSTEM USER</td> </tr>
                                                            <tr>
                                                              <td colspan="3" style="color:#09C; font-weight:bold;">Please select details of the user</td> </tr>
                                                             <tr>
                                                               <td colspan="3">&nbsp;</td> </tr>
         <form action="system_user_conf.php" method="post">
       <tr>
         <td width="29%" class="gred">Employee's Name</td> <td colspan="2">
         <select name="emp" required = "required">
           <option value=""> -- Select Employee --</option>
           <?php
           while($tch = mysql_fetch_array($gt_teach))
		   {
		   
		   ?>
        
        <option value="<?php echo $tch['staffid']; ?>" > <?php echo $tch['fulname']; ?> </option>
        
           <?php
		   }
		   ?>
           </select></td></tr>
      
         <tr>
         <td class="gred">User Level</td> <td colspan="2">
        <select name="level" required = "required">
        	<option value=""> --- Select Level --- </option>
            <option value="1"> Admin </option>
            <option value="2"> Class Teacher</option>
            <option value="3" > Subject Teacher </option> 
            
        </select></td></tr>
         
         <tr>
         <td class="gred">User ID</td> <td colspan="2">
         <input type="text" name="username" size="40" required = "required"/>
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